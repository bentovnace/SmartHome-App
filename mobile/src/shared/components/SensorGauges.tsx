import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  LinearGradient as SvgLinearGradient,
  Path,
  Stop,
} from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/src/hooks/useColors';

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number) {
  const start = polarToCartesian(cx, cy, r, startDeg);
  const end = polarToCartesian(cx, cy, r, endDeg);
  const sweep = endDeg - startDeg;
  const largeArc = Math.abs(sweep) > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

/**
 * Clean Weather-Style Environment Summary Card (inspired by modern SmartHome UI)
 */
export function EnvironmentSummaryCard({
  temperature,
  humidity,
  smokeLevel,
  gasLevel,
  fireAlertActive,
}: {
  temperature: number;
  humidity: number;
  smokeLevel: number;
  gasLevel: number;
  fireAlertActive?: boolean;
}) {
  const colors = useColors();
  const statusLabel = fireAlertActive
    ? 'Cảnh báo cháy!'
    : temperature >= 45
      ? 'Nhiệt cao'
      : temperature >= 22
        ? 'Thoải mái'
        : 'Mát mẻ';

  return (
    <View
      style={[
        styles.bentoCard,
        styles.envCard,
        {
          backgroundColor: colors.surface,
          borderColor: fireAlertActive ? colors.error : colors.border,
        },
      ]}
    >
      <View style={styles.envTopRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.envCaption, { color: colors.textMuted }]}>
            Không khí & Môi trường trong nhà
          </Text>
          <View style={styles.envTempRow}>
            <Text
              style={[
                styles.envTempHero,
                { color: fireAlertActive ? colors.error : colors.textDark },
              ]}
              numberOfLines={1}
            >
              {temperature.toFixed(1)}°C
            </Text>
            <Text
              style={[
                styles.envStatusText,
                { color: fireAlertActive ? colors.error : colors.textMuted },
              ]}
              numberOfLines={1}
            >
              {statusLabel}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.envIconCircle,
            { backgroundColor: fireAlertActive ? colors.errorBg : colors.primaryLight },
          ]}
        >
          <Ionicons
            name={fireAlertActive ? 'flame' : 'partly-sunny'}
            size={28}
            color={fireAlertActive ? colors.error : colors.primary}
          />
        </View>
      </View>

      <View style={[styles.envDivider, { backgroundColor: colors.border }]} />

      <View style={styles.envMetricsRow}>
        <View style={styles.envMetricCol}>
          <Text style={[styles.envMetricLabel, { color: colors.textMuted }]}>Độ ẩm</Text>
          <Text style={[styles.envMetricVal, { color: colors.textDark }]}>
            {humidity.toFixed(1)} %
          </Text>
        </View>
        <View style={styles.envMetricCol}>
          <Text style={[styles.envMetricLabel, { color: colors.textMuted }]}>Khói</Text>
          <Text
            style={[
              styles.envMetricVal,
              { color: smokeLevel >= 200 ? colors.error : colors.textDark },
            ]}
          >
            {smokeLevel} ppm
          </Text>
        </View>
        <View style={styles.envMetricCol}>
          <Text style={[styles.envMetricLabel, { color: colors.textMuted }]}>Khí Gas</Text>
          <Text
            style={[
              styles.envMetricVal,
              { color: gasLevel >= 200 ? colors.error : colors.textDark },
            ]}
          >
            {gasLevel} ppm
          </Text>
        </View>
      </View>
    </View>
  );
}

/**
 * Circular Smart Ring Temperature Card (symmetric mobile layout, zero text wrapping)
 */
export function ThermometerGauge({
  temperature,
  fireAlertActive,
  compact = false,
}: {
  temperature: number;
  fireAlertActive?: boolean;
  compact?: boolean;
}) {
  const colors = useColors();
  const minT = 0;
  const maxT = 70;
  const clamped = Math.max(minT, Math.min(maxT, temperature));
  const ratio = (clamped - minT) / (maxT - minT);

  const size = compact ? 122 : 148;
  const cx = size / 2;
  const cy = size / 2;
  const ringR = compact ? 42 : 52;
  const startDeg = 135;
  const sweepDeg = 270;
  const activeEndDeg = startDeg + Math.max(0.04, ratio) * sweepDeg;
  const thumb = polarToCartesian(cx, cy, ringR, activeEndDeg);

  const ringColor =
    fireAlertActive || temperature >= 57
      ? '#EF4444'
      : temperature >= 45
        ? '#F59E0B'
        : '#0BB5AD';
  const statusLabel =
    fireAlertActive || temperature >= 57
      ? 'Báo cháy!'
      : temperature >= 45
        ? 'Cảnh báo'
        : temperature >= 22
          ? 'Thoải mái'
          : 'Mát mẻ';

  return (
    <View
      style={[
        styles.bentoCard,
        compact && styles.bentoHalf,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View style={styles.cardHeader}>
        <View style={[styles.badgeIcon, { backgroundColor: colors.primaryLight }]}>
          <Ionicons name="thermometer-outline" size={15} color={colors.primary} />
        </View>
        <Text style={[styles.cardTitle, { color: colors.textDark }]} numberOfLines={1}>
          Nhiệt độ
        </Text>
      </View>

      <View style={styles.ringWrap}>
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
            <Defs>
              <SvgLinearGradient id="tempRingGrad" x1="0" y1="1" x2="1" y2="0">
                <Stop offset="0" stopColor={ringColor} stopOpacity="0.45" />
                <Stop offset="1" stopColor={ringColor} />
              </SvgLinearGradient>
            </Defs>

            {/* Dotted outer dial ticks */}
            {Array.from({ length: 13 }, (_, idx) => {
              const ang = startDeg + (idx / 12) * sweepDeg;
              const dotPos = polarToCartesian(cx, cy, ringR + 10, ang);
              return (
                <Circle
                  key={idx}
                  cx={dotPos.x}
                  cy={dotPos.y}
                  r={idx % 6 === 0 ? 1.8 : 1.2}
                  fill={ang <= activeEndDeg ? ringColor : colors.border}
                />
              );
            })}

            {/* Soft tinted center disc */}
            <Circle
              cx={cx}
              cy={cy}
              r={ringR - 6}
              fill={fireAlertActive ? '#FEE2E2' : '#E7F8F7'}
            />

            {/* Background arc */}
            <Path
              d={describeArc(cx, cy, ringR, startDeg, startDeg + sweepDeg)}
              stroke={colors.surfaceAlt}
              strokeWidth={compact ? 8 : 10}
              strokeLinecap="round"
              fill="none"
            />

            {/* Active arc */}
            <Path
              d={describeArc(cx, cy, ringR, startDeg, activeEndDeg)}
              stroke="url(#tempRingGrad)"
              strokeWidth={compact ? 8 : 10}
              strokeLinecap="round"
              fill="none"
            />

            {/* Indicator knob */}
            <Circle
              cx={thumb.x}
              cy={thumb.y}
              r={compact ? 6.5 : 7.5}
              fill="#FFFFFF"
              stroke={ringColor}
              strokeWidth={3}
            />
          </Svg>

          <View style={styles.ringCenterOverlay} pointerEvents="none">
            <Ionicons name="thermometer" size={compact ? 14 : 16} color={ringColor} />
            <Text
              style={[
                styles.ringBigValue,
                { fontSize: compact ? 18 : 22, color: colors.textDark },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {temperature.toFixed(1)}°C
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.statusChip,
            { backgroundColor: fireAlertActive ? '#FEE2E2' : colors.primaryLight, marginTop: 2 },
          ]}
        >
          <Text
            style={[
              styles.statusChipText,
              { color: fireAlertActive ? '#EF4444' : colors.primary },
            ]}
            numberOfLines={1}
          >
            {statusLabel}
          </Text>
        </View>

        <Text
          style={[styles.ringFootHint, { color: colors.textMuted }]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          Cảnh báo ≥45° • Cháy ≥57°
        </Text>
      </View>
    </View>
  );
}

/**
 * Circular Smart Ring Humidity Card (matches Temperature card cleanly)
 */
export function HumidityDialGauge({
  humidity,
  compact = false,
}: {
  humidity: number;
  compact?: boolean;
}) {
  const colors = useColors();
  const clamped = Math.max(0, Math.min(100, humidity));
  const ratio = clamped / 100;

  const size = compact ? 122 : 148;
  const cx = size / 2;
  const cy = size / 2;
  const ringR = compact ? 42 : 52;
  const startDeg = 135;
  const sweepDeg = 270;
  const activeEndDeg = startDeg + Math.max(0.04, ratio) * sweepDeg;
  const thumb = polarToCartesian(cx, cy, ringR, activeEndDeg);

  const ringColor = clamped < 35 ? '#F59E0B' : clamped <= 70 ? '#0BB5AD' : '#0EA5E9';
  const comfortText = clamped < 35 ? 'Khô' : clamped <= 70 ? 'Thoải mái' : 'Ẩm ướt';

  return (
    <View
      style={[
        styles.bentoCard,
        compact && styles.bentoHalf,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View style={styles.cardHeader}>
        <View style={[styles.badgeIcon, { backgroundColor: '#E0F2FE' }]}>
          <Ionicons name="water" size={15} color="#0284C7" />
        </View>
        <Text style={[styles.cardTitle, { color: colors.textDark }]} numberOfLines={1}>
          Độ ẩm
        </Text>
      </View>

      <View style={styles.ringWrap}>
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
            <Defs>
              <SvgLinearGradient id="humidRingGrad" x1="0" y1="1" x2="1" y2="0">
                <Stop offset="0" stopColor={ringColor} stopOpacity="0.45" />
                <Stop offset="1" stopColor={ringColor} />
              </SvgLinearGradient>
            </Defs>

            {Array.from({ length: 13 }, (_, idx) => {
              const ang = startDeg + (idx / 12) * sweepDeg;
              const dotPos = polarToCartesian(cx, cy, ringR + 10, ang);
              return (
                <Circle
                  key={idx}
                  cx={dotPos.x}
                  cy={dotPos.y}
                  r={idx % 6 === 0 ? 1.8 : 1.2}
                  fill={ang <= activeEndDeg ? ringColor : colors.border}
                />
              );
            })}

            <Circle cx={cx} cy={cy} r={ringR - 6} fill="#E0F2FE" />

            <Path
              d={describeArc(cx, cy, ringR, startDeg, startDeg + sweepDeg)}
              stroke={colors.surfaceAlt}
              strokeWidth={compact ? 8 : 10}
              strokeLinecap="round"
              fill="none"
            />

            <Path
              d={describeArc(cx, cy, ringR, startDeg, activeEndDeg)}
              stroke="url(#humidRingGrad)"
              strokeWidth={compact ? 8 : 10}
              strokeLinecap="round"
              fill="none"
            />

            <Circle
              cx={thumb.x}
              cy={thumb.y}
              r={compact ? 6.5 : 7.5}
              fill="#FFFFFF"
              stroke={ringColor}
              strokeWidth={3}
            />
          </Svg>

          <View style={styles.ringCenterOverlay} pointerEvents="none">
            <Ionicons name="water" size={compact ? 14 : 16} color={ringColor} />
            <Text
              style={[
                styles.ringBigValue,
                { fontSize: compact ? 18 : 22, color: colors.textDark },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {clamped.toFixed(1)}%
            </Text>
          </View>
        </View>

        <View style={[styles.statusChip, { backgroundColor: colors.primaryLight, marginTop: 2 }]}>
          <Text style={[styles.statusChipText, { color: colors.primary }]} numberOfLines={1}>
            {comfortText}
          </Text>
        </View>

        <Text
          style={[styles.ringFootHint, { color: colors.textMuted }]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          Lý tưởng: 35% – 70%
        </Text>
      </View>
    </View>
  );
}

/**
 * Modern Oklahome Circular Smoke & Gas Monitor Card
 */
export function SmokeGasGauge({
  smokeLevel,
  gasLevel = 0,
  alarmState,
  warmupRemainingSec = 0,
  sensorFault = false,
  flameDetected = false,
  fireAlertActive,
}: {
  smokeLevel: number;
  gasLevel?: number;
  alarmState?: string;
  warmupRemainingSec?: number;
  sensorFault?: boolean;
  flameDetected?: boolean;
  fireAlertActive?: boolean;
}) {
  const colors = useColors();
  const peakLevel = Math.max(smokeLevel, gasLevel);
  const maxSmoke = 400;
  const ratio = Math.min(1, Math.max(0.03, peakLevel / maxSmoke));

  const ringSize = 124;
  const cx = ringSize / 2;
  const cy = ringSize / 2;
  const ringR = 44;
  const startDeg = 135;
  const sweepDeg = 270;
  const activeEndDeg = startDeg + ratio * sweepDeg;
  const thumb = polarToCartesian(cx, cy, ringR, activeEndDeg);

  const tierInfo = sensorFault
    ? { label: 'LỖI CẢM BIẾN', color: '#D97706', tint: '#FEF3C7', levelIdx: 1 }
    : warmupRemainingSec > 0
      ? { label: `LÀM NÓNG ${warmupRemainingSec}s`, color: '#0284C7', tint: '#E0F2FE', levelIdx: 0 }
      : fireAlertActive || peakLevel >= 200 || flameDetected || alarmState === 'ALARM_FIRE' || alarmState === 'ALARM_GAS'
        ? { label: 'NGUY HIỂM', color: '#EF4444', tint: '#FEE2E2', levelIdx: 2 }
        : peakLevel >= 120 || alarmState === 'WARN'
          ? { label: 'CẢNH BÁO', color: '#F59E0B', tint: '#FEF3C7', levelIdx: 1 }
          : { label: 'AN TOÀN', color: '#0BB5AD', tint: '#E7F8F7', levelIdx: 0 };

  const smokePct = Math.min(100, Math.round((smokeLevel / maxSmoke) * 100));
  const gasPct = Math.min(100, Math.round((gasLevel / maxSmoke) * 100));
  const smokeColor = smokeLevel >= 200 ? '#EF4444' : smokeLevel >= 120 ? '#F59E0B' : '#0BB5AD';
  const gasColor = gasLevel >= 200 ? '#EF4444' : gasLevel >= 120 ? '#F59E0B' : '#0EA5E9';

  return (
    <View
      style={[
        styles.bentoCard,
        {
          backgroundColor: colors.surface,
          borderColor: fireAlertActive ? colors.error : sensorFault ? '#F59E0B' : colors.border,
          marginBottom: 12,
        },
      ]}
    >
      <View style={styles.cardHeader}>
        <View style={[styles.badgeIcon, { backgroundColor: tierInfo.tint }]}>
          <Ionicons
            name={fireAlertActive ? 'flame' : sensorFault ? 'alert-circle' : 'cloud-outline'}
            size={15}
            color={tierInfo.color}
          />
        </View>
        <Text style={[styles.cardTitle, { color: colors.textDark, flex: 1 }]} numberOfLines={1}>
          Khói & Khí Gas
        </Text>
        <View style={[styles.statusChip, { backgroundColor: tierInfo.tint }]}>
          <Text style={[styles.statusChipText, { color: tierInfo.color }]}>{tierInfo.label}</Text>
        </View>
      </View>

      <View style={styles.gasModernRow}>
        {/* Left: Circular Peak Air Quality Ring */}
        <View style={{ width: ringSize, height: ringSize, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={ringSize} height={ringSize} viewBox={`0 0 ${ringSize} ${ringSize}`}>
            <Defs>
              <SvgLinearGradient id="smokeRingGrad" x1="0" y1="1" x2="1" y2="0">
                <Stop offset="0" stopColor={tierInfo.color} stopOpacity="0.45" />
                <Stop offset="1" stopColor={tierInfo.color} />
              </SvgLinearGradient>
            </Defs>

            {Array.from({ length: 13 }, (_, idx) => {
              const ang = startDeg + (idx / 12) * sweepDeg;
              const dotPos = polarToCartesian(cx, cy, ringR + 10, ang);
              return (
                <Circle
                  key={idx}
                  cx={dotPos.x}
                  cy={dotPos.y}
                  r={idx % 6 === 0 ? 1.8 : 1.2}
                  fill={ang <= activeEndDeg ? tierInfo.color : colors.border}
                />
              );
            })}

            <Circle cx={cx} cy={cy} r={ringR - 6} fill={tierInfo.tint} />

            <Path
              d={describeArc(cx, cy, ringR, startDeg, startDeg + sweepDeg)}
              stroke={colors.surfaceAlt}
              strokeWidth={8.5}
              strokeLinecap="round"
              fill="none"
            />

            <Path
              d={describeArc(cx, cy, ringR, startDeg, activeEndDeg)}
              stroke="url(#smokeRingGrad)"
              strokeWidth={8.5}
              strokeLinecap="round"
              fill="none"
            />

            <Circle
              cx={thumb.x}
              cy={thumb.y}
              r={6.5}
              fill="#FFFFFF"
              stroke={tierInfo.color}
              strokeWidth={3}
            />
          </Svg>

          <View style={styles.ringCenterOverlay} pointerEvents="none">
            <Ionicons name="shield-checkmark" size={14} color={tierInfo.color} />
            <Text
              style={[styles.ringBigValue, { fontSize: 18, color: colors.textDark }]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {peakLevel} ppm
            </Text>
          </View>
        </View>

        {/* Right: Dual Clean Metric Bars (Smoke & Gas) */}
        <View style={styles.gasBarsCol}>
          <View style={styles.metricBarBlock}>
            <View style={styles.metricBarHeader}>
              <Text style={[styles.metricBarName, { color: colors.textDark }]}>Khói</Text>
              <Text style={[styles.metricBarValue, { color: smokeColor }]}>{smokeLevel} ppm</Text>
            </View>
            <View style={[styles.metricTrack, { backgroundColor: colors.surfaceAlt }]}>
              <View
                style={[
                  styles.metricFill,
                  { width: `${Math.max(6, smokePct)}%`, backgroundColor: smokeColor },
                ]}
              />
            </View>
          </View>

          <View style={styles.metricBarBlock}>
            <View style={styles.metricBarHeader}>
              <Text style={[styles.metricBarName, { color: colors.textDark }]}>Khí Gas</Text>
              <Text style={[styles.metricBarValue, { color: gasColor }]}>{gasLevel} ppm</Text>
            </View>
            <View style={[styles.metricTrack, { backgroundColor: colors.surfaceAlt }]}>
              <View
                style={[
                  styles.metricFill,
                  { width: `${Math.max(6, gasPct)}%`, backgroundColor: gasColor },
                ]}
              />
            </View>
          </View>

          <Text style={[styles.gasThresholdNote, { color: colors.textMuted }]} numberOfLines={1}>
            Cảnh báo ≥120 • Báo động ≥200 ppm
          </Text>
        </View>
      </View>

      {/* Bottom 3-Tier Status Strip */}
      <View style={styles.tierPillsRow}>
        {(
          [
            { idx: 0, label: 'An toàn <120', color: '#0BB5AD', tint: '#E7F8F7' },
            { idx: 1, label: 'Cảnh báo ≥120', color: '#F59E0B', tint: '#FEF3C7' },
            { idx: 2, label: 'Nguy hiểm ≥200', color: '#EF4444', tint: '#FEE2E2' },
          ] as const
        ).map((tier) => {
          const active = tierInfo.levelIdx === tier.idx;
          return (
            <View
              key={tier.idx}
              style={[
                styles.tierPill,
                {
                  backgroundColor: active ? tier.tint : colors.surfaceAlt,
                  borderColor: active ? tier.color + '66' : 'transparent',
                },
              ]}
            >
              <View style={[styles.tierPillDot, { backgroundColor: tier.color }]} />
              <Text
                style={[
                  styles.tierPillText,
                  { color: active ? tier.color : colors.textMuted, fontWeight: active ? '800' : '600' },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {tier.label}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bentoCard: {
    borderRadius: 22,
    padding: 14,
    borderWidth: 1,
    shadowColor: '#142B3B',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  bentoHalf: {
    flex: 1,
  },
  envCard: {
    padding: 16,
    marginBottom: 12,
  },
  envTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  envCaption: {
    fontSize: 11.5,
    fontWeight: '600',
    marginBottom: 4,
  },
  envTempRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  envTempHero: {
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.6,
  },
  envStatusText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  envIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  envDivider: {
    height: 1,
    marginVertical: 12,
    opacity: 0.7,
  },
  envMetricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  envMetricCol: {
    flex: 1,
  },
  envMetricLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 2,
  },
  envMetricVal: {
    fontSize: 14,
    fontWeight: '800',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 6,
  },
  badgeIcon: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  ringWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCenterOverlay: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    width: '68%',
    gap: 2,
  },
  ringBigValue: {
    fontWeight: '900',
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  ringFootHint: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 6,
    textAlign: 'center',
  },
  statusChip: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 99,
  },
  statusChipText: {
    fontSize: 11,
    fontWeight: '800',
  },
  gasModernRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 4,
  },
  gasBarsCol: {
    flex: 1,
    gap: 10,
  },
  metricBarBlock: {
    gap: 4,
  },
  metricBarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metricBarName: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  metricBarValue: {
    fontSize: 13,
    fontWeight: '800',
  },
  metricTrack: {
    height: 8,
    borderRadius: 99,
    overflow: 'hidden',
  },
  metricFill: {
    height: '100%',
    borderRadius: 99,
  },
  gasThresholdNote: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  tierPillsRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 12,
  },
  tierPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  tierPillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  tierPillText: {
    fontSize: 10,
  },
});
