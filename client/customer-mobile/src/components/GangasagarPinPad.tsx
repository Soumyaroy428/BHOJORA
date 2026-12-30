import React, { useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import { colors, radii, spacing, touchTarget, typography } from '@/config/theme';
import type { ActiveRegionBounds } from '@/lib/locationApi';

const CANVAS_HEIGHT = 240;
const KM_PER_DEG_LAT = 111.32;
const NUDGE_STEP_DEG = 0.0045; // ~500m

interface GangasagarPinPadProps {
  regions: ActiveRegionBounds[];
  pin: { lat: number; lng: number } | null;
  onChangePin: (next: { lat: number; lng: number }) => void;
}

/**
 * Interactive Gangasagar coordinate pin-picker (CP-06.05).
 * Projects live backend Phase 1 region centres and radii without hardcoded coordinates
 * or external map API keys. Authoritative serviceability is always checked on the server.
 */
export function GangasagarPinPad({ regions, pin, onChangePin }: GangasagarPinPadProps) {
  const [canvasWidth, setCanvasWidth] = useState(0);

  const bounds = useMemo(() => {
    if (regions.length === 0) return null;
    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;
    for (const r of regions) {
      minLat = Math.min(minLat, r.boundingBox.minLat);
      maxLat = Math.max(maxLat, r.boundingBox.maxLat);
      minLng = Math.min(minLng, r.boundingBox.minLng);
      maxLng = Math.max(maxLng, r.boundingBox.maxLng);
    }
    const latPad = (maxLat - minLat) * 0.14;
    const lngPad = (maxLng - minLng) * 0.14;
    return {
      minLat: minLat - latPad,
      maxLat: maxLat + latPad,
      minLng: minLng - lngPad,
      maxLng: maxLng + lngPad,
    };
  }, [regions]);

  const activeCenter = useMemo(() => {
    const hub = regions.find((r) => r.isCentralHub) ?? regions[0];
    if (!hub) return null;
    return { lat: hub.centerLat, lng: hub.centerLng };
  }, [regions]);

  if (!bounds || !activeCenter) {
    return null;
  }

  const latSpan = bounds.maxLat - bounds.minLat;
  const lngSpan = bounds.maxLng - bounds.minLng;
  const midLatRad = (((bounds.minLat + bounds.maxLat) / 2) * Math.PI) / 180;
  const kmPerDegLng = KM_PER_DEG_LAT * Math.cos(midLatRad);

  const project = (lat: number, lng: number) => ({
    x: ((lng - bounds.minLng) / lngSpan) * canvasWidth,
    y: (1 - (lat - bounds.minLat) / latSpan) * CANVAS_HEIGHT,
  });

  const handleLayout = (event: LayoutChangeEvent) => {
    setCanvasWidth(event.nativeEvent.layout.width);
  };

  const handleTouch = (event: GestureResponderEvent) => {
    if (canvasWidth <= 0) return;
    const { locationX, locationY } = event.nativeEvent;
    const clampedX = Math.max(0, Math.min(canvasWidth, locationX));
    const clampedY = Math.max(0, Math.min(CANVAS_HEIGHT, locationY));
    const lng = bounds.minLng + (clampedX / canvasWidth) * lngSpan;
    const lat = bounds.minLat + (1 - clampedY / CANVAS_HEIGHT) * latSpan;
    onChangePin({
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
    });
  };

  const nudge = (dLat: number, dLng: number) => {
    const base = pin ?? activeCenter;
    onChangePin({
      lat: Number((base.lat + dLat).toFixed(6)),
      lng: Number((base.lng + dLng).toFixed(6)),
    });
  };

  const pinPos = pin ? project(pin.lat, pin.lng) : null;

  return (
    <View style={styles.wrap}>
      <Text style={typography.caption}>
        Tap anywhere inside the Gangasagar zone pad to place your delivery pin (shaded circles
        represent live Phase 1 coverage zones).
      </Text>

      <Pressable
        accessibilityRole="adjustable"
        accessibilityLabel="Gangasagar delivery zone pin pad"
        onLayout={handleLayout}
        onPress={handleTouch}
        style={styles.canvas}
      >
        {canvasWidth > 0 &&
          regions.map((region) => {
            const center = project(region.centerLat, region.centerLng);
            const rx = (region.radiusKm / kmPerDegLng / lngSpan) * canvasWidth;
            const ry = (region.radiusKm / KM_PER_DEG_LAT / latSpan) * CANVAS_HEIGHT;
            return (
              <React.Fragment key={region.regionId}>
                <View
                  pointerEvents="none"
                  style={[
                    styles.zoneEllipse,
                    region.isCentralHub ? styles.hubEllipse : styles.outerEllipse,
                    {
                      left: center.x - rx,
                      top: center.y - ry,
                      width: rx * 2,
                      height: ry * 2,
                      borderRadius: Math.max(rx, ry),
                    },
                  ]}
                />
                <View
                  pointerEvents="none"
                  style={[styles.zoneCenterDot, { left: center.x - 4, top: center.y - 4 }]}
                />
                <Text
                  pointerEvents="none"
                  style={[
                    styles.zoneLabel,
                    {
                      left: Math.max(4, Math.min(canvasWidth - 96, center.x - 46)),
                      top: Math.max(4, center.y + 6),
                    },
                  ]}
                  numberOfLines={1}
                >
                  {region.displayName}
                </Text>
              </React.Fragment>
            );
          })}

        {canvasWidth > 0 && pinPos ? (
          <View
            pointerEvents="none"
            style={[
              styles.pinMarker,
              {
                left: Math.max(0, Math.min(canvasWidth - 20, pinPos.x - 10)),
                top: Math.max(0, Math.min(CANVAS_HEIGHT - 20, pinPos.y - 10)),
              },
            ]}
          >
            <View style={styles.pinInner} />
          </View>
        ) : null}
      </Pressable>

      <View style={styles.coordBar}>
        <Text style={typography.caption}>
          {pin
            ? `Pin: ${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)}`
            : 'No pin placed yet — tap the zone pad or nudge below.'}
        </Text>
      </View>

      <View style={styles.nudgeRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Move pin north"
          onPress={() => nudge(NUDGE_STEP_DEG, 0)}
          style={styles.nudgeBtn}
        >
          <Text style={styles.nudgeText}>N ↑</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Move pin south"
          onPress={() => nudge(-NUDGE_STEP_DEG, 0)}
          style={styles.nudgeBtn}
        >
          <Text style={styles.nudgeText}>S ↓</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Move pin west"
          onPress={() => nudge(0, -NUDGE_STEP_DEG)}
          style={styles.nudgeBtn}
        >
          <Text style={styles.nudgeText}>W ←</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Move pin east"
          onPress={() => nudge(0, NUDGE_STEP_DEG)}
          style={styles.nudgeBtn}
        >
          <Text style={styles.nudgeText}>E →</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.xs,
  },
  canvas: {
    height: CANVAS_HEIGHT,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
    overflow: 'hidden',
    position: 'relative',
  },
  zoneEllipse: {
    position: 'absolute',
    borderWidth: 1.5,
  },
  hubEllipse: {
    backgroundColor: 'rgba(52, 75, 62, 0.14)',
    borderColor: colors.success,
  },
  outerEllipse: {
    backgroundColor: 'rgba(228, 167, 70, 0.16)',
    borderColor: colors.accent,
  },
  zoneCenterDot: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.successInk,
  },
  zoneLabel: {
    position: 'absolute',
    width: 92,
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '700',
    color: colors.ink800,
  },
  pinMarker: {
    position: 'absolute',
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinInner: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.surface,
  },
  coordBar: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radii.input,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  nudgeRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  nudgeBtn: {
    flex: 1,
    minHeight: touchTarget.min,
    borderRadius: radii.input,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nudgeText: {
    ...typography.caption,
    color: colors.ink800,
    fontWeight: '700',
  },
});
