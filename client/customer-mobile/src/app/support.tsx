import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppButton } from '@/components/AppButton';
import { AppTextInput } from '@/components/AppTextInput';
import { ScreenContainer } from '@/components/ScreenContainer';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/StateViews';
import { colors, radii, spacing, typography } from '@/config/theme';
import { MobileApiError } from '@/lib/apiClient';
import { useAuth } from '@/lib/authContext';
import {
  createSupportApi,
  type SupportTicketCategory,
  type SupportTicketSummary,
} from '@/lib/supportApi';

const CATEGORIES: Array<{ label: string; value: SupportTicketCategory }> = [
  { label: 'General', value: 'GENERAL_QUERY' },
  { label: 'Delivery Delay', value: 'DELIVERY_DELAY' },
  { label: 'Missing Items', value: 'MISSING_ITEMS' },
  { label: 'Wrong Order', value: 'WRONG_ORDER' },
  { label: 'Payment / COD', value: 'PAYMENT_ISSUE' },
  { label: 'Food Safety', value: 'FOOD_SAFETY' },
];

/**
 * 16. Help & Support screen — wired to GET/POST /api/v1/support/tickets.
 */
export default function SupportScreen() {
  const router = useRouter();
  const { apiClient, isAuthenticated } = useAuth();
  const supportApi = useMemo(() => createSupportApi(apiClient), [apiClient]);

  const [tickets, setTickets] = useState<SupportTicketSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [category, setCategory] = useState<SupportTicketCategory>('GENERAL_QUERY');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [orderId, setOrderId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const loadTickets = useCallback(async () => {
    if (!isAuthenticated) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setLoadError(null);
    try {
      const res = await supportApi.listTickets(controller.signal);
      setTickets(res.tickets);
    } catch (err) {
      if (err instanceof MobileApiError && err.code === 'REQUEST_TIMEOUT') return;
      setLoadError(err instanceof Error ? err.message : 'Unable to load support tickets.');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, supportApi]);

  useEffect(() => {
    void loadTickets();
    return () => abortRef.current?.abort();
  }, [loadTickets]);

  if (!isAuthenticated) {
    return (
      <ScreenContainer>
        <EmptyState
          title="Sign in for Help & Support"
          description="Log in to raise a support request or track your existing Gangasagar delivery tickets."
          actionLabel="Login or Register"
          onAction={() => router.push('/(auth)/login')}
        />
      </ScreenContainer>
    );
  }

  const handleSubmit = async () => {
    const cleanSubject = subject.trim();
    const cleanDesc = description.trim();
    setFormError(null);
    setSuccessMsg(null);

    if (cleanSubject.length < 5) {
      setFormError('Subject must be at least 5 characters.');
      return;
    }
    if (cleanDesc.length < 10) {
      setFormError('Description must be at least 10 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await supportApi.createTicket({
        category,
        subject: cleanSubject,
        description: cleanDesc,
        ...(orderId.trim() ? { orderId: orderId.trim() } : {}),
      });
      setTickets((prev) => [created.ticket, ...prev]);
      setSubject('');
      setDescription('');
      setOrderId('');
      setSuccessMsg(`Ticket #${created.ticket.ticketId} submitted.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not submit support request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScreenContainer scrollable>
      <Text style={typography.title}>Help &amp; Support</Text>

      <View style={styles.panel}>
        <Text style={typography.heading}>Raise a Support Ticket</Text>
        <View style={styles.chipWrap}>
          {CATEGORIES.map((cat) => {
            const active = cat.value === category;
            return (
              <Pressable
                key={cat.value}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setCategory(cat.value)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{cat.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <AppTextInput
          label="Subject"
          placeholder="Brief summary (min 5 characters)"
          value={subject}
          onChangeText={setSubject}
        />
        <AppTextInput
          label="Description"
          placeholder="Tell us what happened (min 10 characters)"
          value={description}
          onChangeText={setDescription}
          multiline
        />
        <AppTextInput
          label="Order ID (optional)"
          placeholder="e.g. ord_..."
          value={orderId}
          onChangeText={setOrderId}
          autoCapitalize="none"
        />

        {formError ? (
          <Text style={styles.errorText} accessibilityRole="alert">
            {formError}
          </Text>
        ) : null}
        {successMsg ? <Text style={styles.successText}>{successMsg}</Text> : null}

        <AppButton label="Submit ticket" loading={submitting} onPress={() => void handleSubmit()} />
      </View>

      <View style={styles.panel}>
        <Text style={typography.heading}>Your Tickets</Text>
        {loading ? (
          <LoadingState message="Loading tickets..." />
        ) : loadError ? (
          <ErrorBanner message={loadError} onRetry={() => void loadTickets()} />
        ) : tickets.length === 0 ? (
          <Text style={typography.caption}>No support tickets raised yet.</Text>
        ) : (
          tickets.map((tkt) => (
            <View key={tkt.ticketId} style={styles.ticketRow}>
              <Text style={typography.label}>{tkt.subject}</Text>
              <Text style={typography.caption}>
                #{tkt.ticketId} · {tkt.category.replace(/_/g, ' ')} · {tkt.status}
              </Text>
            </View>
          ))
        )}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.panel,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    ...typography.caption,
    color: colors.ink800,
    fontWeight: '600',
  },
  chipTextActive: {
    color: colors.surface,
  },
  errorText: {
    ...typography.caption,
    color: colors.danger,
  },
  successText: {
    ...typography.caption,
    color: colors.successInk,
    fontWeight: '700',
  },
  ticketRow: {
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 2,
  },
});
