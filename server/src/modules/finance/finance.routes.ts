import { Router, type NextFunction, type Request, type Response } from 'express';
import type { AppConfig } from '../../config/env-types';
import { sendSuccess } from '../../contracts/api';
import { createRequireAuthMiddleware, getAuthContext } from '../../middleware/auth';
import { AppError } from '../../middleware/error-handler';
import {
  createRequirePermissionMiddleware,
  getRbacContext,
  resolveRbacRequestContext,
} from '../../middleware/rbac';
import type { DeliveryStore } from '../delivery/delivery.store';
import type { IdentityService } from '../identity/identity.service';
import type { UserRole } from '../identity/identity.types';
import { assertMfaSatisfiedForRole, type Permission } from '../rbac/rbac.policy';
import type { RbacStore } from '../rbac/rbac.store';
import type { FinanceService } from './finance.service';

const ADMIN_FINANCE_ROLES: readonly UserRole[] = ['FINANCE_ADMIN', 'OPS_ADMIN', 'SUPER_ADMIN'];
const COD_COLLECT_ROLES: readonly UserRole[] = [
  'DELIVERY_PARTNER',
  'FINANCE_ADMIN',
  'OPS_ADMIN',
  'SUPER_ADMIN',
];

function wrapAsync(
  handler: (req: Request, res: Response) => Promise<void>,
): (req: Request, res: Response, next: NextFunction) => void {
  return (req, res, next) => {
    void handler(req, res).catch(next);
  };
}

export interface CreateFinanceRouterParams {
  identityService: IdentityService;
  financeService: FinanceService;
  rbacStore?: RbacStore;
  deliveryStore?: DeliveryStore;
  config: Pick<AppConfig, 'corsAllowedOrigins'>;
}

export function createFinanceRouter(params: CreateFinanceRouterParams): Router {
  const { identityService, financeService, rbacStore, deliveryStore, config } = params;
  const router = Router();
  const requireAuth = createRequireAuthMiddleware(identityService, config.corsAllowedOrigins);
  const requirePerm = (perm: Permission) => createRequirePermissionMiddleware(perm, rbacStore);

  router.get(
    '/finance/refunds',
    requireAuth,
    requirePerm('finance:settlement:read'),
    wrapAsync(async (_req, res) => {
      const refunds = await financeService.getRefunds();
      sendSuccess(res, 200, { refunds });
    }),
  );

  router.post(
    '/finance/refunds',
    requireAuth,
    wrapAsync(async (req, res) => {
      const auth = getAuthContext(res);
      const refund = await financeService.createRefundRequest(auth.userId, req.body, auth.roles);
      sendSuccess(res, 201, { refund });
    }),
  );

  router.post(
    '/finance/refunds/:refundId/approve',
    requireAuth,
    requirePerm('finance:refund:approve'),
    wrapAsync(async (req, res) => {
      const ctx = getRbacContext(res);
      const refund = await financeService.approveRefund(
        ctx.userId,
        ctx.activeRole,
        ctx.mfaVerified,
        req.params['refundId'] as string,
        req.body,
      );
      sendSuccess(res, 200, { refund });
    }),
  );

  router.get(
    '/finance/settlement-batches',
    requireAuth,
    requirePerm('finance:settlement:read'),
    wrapAsync(async (_req, res) => {
      const batches = await financeService.listSettlementBatches();
      sendSuccess(res, 200, { batches });
    }),
  );

  router.post(
    '/finance/settlement-batches',
    requireAuth,
    requirePerm('finance:settlement:read'),
    wrapAsync(async (req, res) => {
      const ctx = getRbacContext(res);
      const batch = await financeService.createSettlementBatch(
        ctx.userId,
        ctx.activeRole,
        ctx.mfaVerified,
        req.body,
      );
      sendSuccess(res, 201, { batch });
    }),
  );

  router.post(
    '/finance/reconciliations',
    requireAuth,
    requirePerm('finance:settlement:read'),
    wrapAsync(async (req, res) => {
      const ctx = getRbacContext(res);
      const reconciliation = await financeService.createPayoutReconciliation(
        ctx.userId,
        ctx.activeRole,
        ctx.mfaVerified,
        req.body,
      );
      sendSuccess(res, 201, { reconciliation });
    }),
  );

  router.get(
    '/finance/ledger',
    requireAuth,
    requirePerm('finance:settlement:read'),
    wrapAsync(async (_req, res) => {
      const entries = await financeService.listLedgerEntries();
      sendSuccess(res, 200, { entries });
    }),
  );

  router.get(
    '/finance/summary',
    requireAuth,
    requirePerm('finance:settlement:read'),
    wrapAsync(async (_req, res) => {
      const [refunds, batches, entries] = await Promise.all([
        financeService.getRefunds(),
        financeService.listSettlementBatches(),
        financeService.listLedgerEntries(),
      ]);
      sendSuccess(res, 200, { refunds, batches, entries });
    }),
  );

  // --- Phase 11 (CP-11.03): COD Cash Ledger, Handover & Outlet Settlements ---

  router.post(
    '/finance/cod/collect',
    requireAuth,
    wrapAsync(async (req, res) => {
      const ctx = resolveRbacRequestContext(req, res);
      const isAllowed =
        COD_COLLECT_ROLES.includes(ctx.activeRole) ||
        ctx.roles.some((r) => COD_COLLECT_ROLES.includes(r));
      if (!isAllowed) {
        throw new AppError(
          403,
          'FORBIDDEN',
          'Only riders or operations/finance admins may collect COD',
        );
      }

      const raw = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
        string,
        unknown
      >;
      let partnerId = typeof raw['partnerId'] === 'string' ? raw['partnerId'] : '';
      const isPrivileged = ctx.roles.some((r) => ADMIN_FINANCE_ROLES.includes(r));
      if (!isPrivileged) {
        if (!deliveryStore) {
          throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Delivery store unavailable');
        }
        const ownPartner = await deliveryStore.getPartnerByUserId(ctx.userId);
        if (!ownPartner) {
          throw new AppError(404, 'NOT_FOUND', 'Delivery partner profile not found');
        }
        partnerId = ownPartner.partnerId;
      }

      const sanitized = {
        orderId: raw['orderId'],
        partnerId,
        amountPaise: raw['amountPaise'],
        ...(raw['note'] !== undefined ? { note: raw['note'] } : {}),
      };
      const result = await financeService.recordCodCollection(ctx.userId, sanitized);
      sendSuccess(res, result.idempotentReplay ? 200 : 201, result);
    }),
  );

  router.post(
    '/finance/cod/handovers',
    requireAuth,
    requirePerm('finance:settlement:read'),
    wrapAsync(async (req, res) => {
      const ctx = getRbacContext(res);
      assertMfaSatisfiedForRole(ctx.activeRole, ctx.mfaVerified);
      const handover = await financeService.recordCodHandover(ctx.userId, req.body);
      sendSuccess(res, 201, { handover });
    }),
  );

  router.get(
    '/finance/cod/summary',
    requireAuth,
    requirePerm('finance:settlement:read'),
    wrapAsync(async (_req, res) => {
      const summary = await financeService.getCodSummary();
      sendSuccess(res, 200, { summary });
    }),
  );

  router.get(
    '/finance/riders/me/cod-ledger',
    requireAuth,
    requirePerm('delivery:earnings:own:read'),
    wrapAsync(async (_req, res) => {
      const ctx = getRbacContext(res);
      if (!deliveryStore) {
        throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Delivery store unavailable');
      }
      const partner = await deliveryStore.getPartnerByUserId(ctx.userId);
      if (!partner) {
        throw new AppError(404, 'NOT_FOUND', 'Delivery partner profile not found');
      }
      const ledger = await financeService.getRiderCodBalance(partner.partnerId);
      sendSuccess(res, 200, ledger);
    }),
  );

  router.get(
    '/finance/outlets/:outletId/settlements',
    requireAuth,
    wrapAsync(async (req, res) => {
      const ctx = resolveRbacRequestContext(req, res);
      const outletId = req.params['outletId'] as string;
      const isAdmin = ctx.roles.some((r) => ADMIN_FINANCE_ROLES.includes(r));
      if (!isAdmin) {
        const isRestaurantStaff = ctx.roles.some(
          (r) => r === 'RESTAURANT_OWNER' || r === 'RESTAURANT_MANAGER',
        );
        if (!isRestaurantStaff) {
          throw new AppError(
            403,
            'FORBIDDEN',
            'Restaurant owner/manager or admin access required for outlet settlements',
          );
        }
        if (rbacStore) {
          const memberships = await rbacStore.listMembershipsForUser(ctx.userId);
          const hasAccess = memberships.some(
            (m) =>
              m.outletId === outletId &&
              m.status === 'ACTIVE' &&
              (m.role === 'RESTAURANT_OWNER' || m.role === 'RESTAURANT_MANAGER'),
          );
          if (!hasAccess) {
            throw new AppError(
              403,
              'FORBIDDEN',
              `Tenant isolation violation: no settlement access for outlet ${outletId}`,
            );
          }
        }
      }
      const batches = await financeService.listOutletSettlements(outletId);
      const totalSettledPaise = batches.reduce(
        (sum, b) => sum + b.payoutRecords.reduce((s, p) => s + p.amountPaise, 0),
        0,
      );
      sendSuccess(res, 200, { outletId, totalSettledPaise, batches });
    }),
  );

  return router;
}
