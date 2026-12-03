import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient as SvgLinearGradient,
  Path,
  Rect,
  Stop,
  Text as SvgText,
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
 * Combined Smoke & Gas Analog Dial + 4-Tier Risk Level Meter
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
  const maxSmoke = 500;
  const clamped = Math.max(0, Math.min(maxSmoke, peakLevel));
  const needleAngle = 180 + (clamped / maxSmoke) * 180;
  const cx = 104;
  const cy = 96;
  const r = 68;
  const tip = polarToCartesian(cx, cy, r - 12, needleAngle);
  const baseLeft = polarToCartesian(cx, cy, 5, needleAngle - 90);
  const baseRight = polarToCartesian(cx, cy, 5, needleAngle + 90);

  const tierInfo = sensorFault
    ? { label: 'LỖI CẢM BIẾN', color: '#D97706' }
    : warmupRemainingSec > 0
      ? { label: `LÀM NÓNG ${warmupRemainingSec}s`, color: '#0284C7' }
      : fireAlertActive || peakLevel >= 200 || flameDetected || alarmState === 'ALARM_FIRE' || alarmState === 'ALARM_GAS'
        ? { label: 'NGUY HIỂM', color: '#EF4444' }
        : peakLevel >= 120 || alarmState === 'WARN'
          ? { label: 'CẢNH BÁO', color: '#F59E0B' }
          : { label: 'AN TOÀN', color: '#16A34A' };

  const tierBarRatio = Math.min(1, peakLevel / 400);
  const markerY = 128 - tierBarRatio * 116;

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
        <View style={[styles.badgeIcon, { backgroundColor: fireAlertActive ? '#FEE2E2' : '#DCFCE7' }]}>
          <Ionicons
            name={fireAlertActive ? 'flame' : sensorFault ? 'alert-circle' : 'cloud-outline'}
            size={15}
            color={fireAlertActive ? '#EF4444' : sensorFault ? '#D97706' : '#16A34A'}
          />
        </View>
        <Text style={[styles.cardTitle, { color: colors.textDark, flex: 1 }]} numberOfLines={1}>
          Khói & Khí Gas
        </Text>
        <View style={[styles.statusChip, { backgroundColor: tierInfo.color + '20' }]}>
          <Text style={[styles.statusChipText, { color: tierInfo.color }]}>{tierInfo.label}</Text>
        </View>
      </View>

      <View style={styles.gasRow}>
        <View style={styles.gasDialCol}>
          <Svg width={208} height={116} viewBox="0 0 208 116">
            <Path d={describeArc(cx, cy, r, 180, 250)} stroke="#86EFAC" strokeWidth="16" fill="none" />
            <Path d={describeArc(cx, cy, r, 250, 305)} stroke="#FDE047" strokeWidth="16" fill="none" />
            <Path d={describeArc(cx, cy, r, 305, 360)} stroke="#FCA5A5" strokeWidth="16" fill="none" />

            {[50, 200, 350].map((tick) => {
              const ang = 180 + (tick / maxSmoke) * 180;
              const p1 = polarToCartesian(cx, cy, r - 9, ang);
              const p2 = polarToCartesian(cx, cy, r - 14, ang);
              const lbl = polarToCartesian(cx, cy, r - 24, ang);
              return (
                <G key={tick}>
                  <Circle cx={p1.x} cy={p1.y} r="1" fill={colors.textMuted} />
                  <Circle cx={p2.x} cy={p2.y} r="1" fill={colors.textMuted} />
                  <SvgText
                    x={lbl.x}
                    y={lbl.y + 3}
                    fontSize="9"
                    fontWeight="700"
                    fill={colors.textMuted}
                    textAnchor="middle"
                  >
                    {tick}
                  </SvgText>
                </G>
              );
            })}

            <Path
              d={`M ${baseLeft.x.toFixed(2)} ${baseLeft.y.toFixed(2)} L ${tip.x.toFixed(2)} ${tip.y.toFixed(2)} L ${baseRight.x.toFixed(2)} ${baseRight.y.toFixed(2)} Z`}
              fill={colors.navy}
            />
            <Circle cx={cx} cy={cy} r="7" fill={colors.navy} />
            <Circle cx={cx} cy={cy} r="3" fill="#FFFFFF" />
          </Svg>

          <Text style={[styles.gasBigValue, { color: tierInfo.color }]}>{peakLevel} ppm</Text>
          <Text style={[styles.gasSubLabel, { color: colors.textMuted }]}>
            Khói: {smokeLevel} ppm • Gas: {gasLevel} ppm
          </Text>
        </View>

        <View style={styles.tierBarCol}>
          <Svg width={108} height={144} viewBox="0 0 108 144">
            <Rect x="38" y="10" width="16" height="30" fill="#EF4444" rx="3" />
            <Rect x="38" y="40" width="16" height="30" fill="#F59E0B" />
            <Rect x="38" y="70" width="16" height="30" fill="#0EA5E9" />
            <Rect x="38" y="100" width="16" height="30" fill="#22C55E" rx="3" />

            <SvgText x="2" y="28" fontSize="8.5" fontWeight="800" fill="#EF4444">
              NGUY
            </SvgText>
            <SvgText x="2" y="58" fontSize="8.5" fontWeight="800" fill="#D97706">
              CAO
            </SvgText>
            <SvgText x="2" y="88" fontSize="8.5" fontWeight="800" fill="#0284C7">
              VỪA
            </SvgText>
            <SvgText x="2" y="118" fontSize="8.5" fontWeight="800" fill="#16A34A">
              THẤP
            </SvgText>

            <Rect x="34" y={markerY - 1} width="36" height="2" fill={colors.navy} />
            <Circle
              cx="84"
              cy={markerY}
              r="14"
              fill={colors.surface}
              stroke={tierInfo.color}
              strokeWidth="2.5"
            />
            <SvgText
              x="84"
              y={markerY + 3.5}
              fontSize="9"
              fontWeight="800"
              fill={colors.textDark}
              textAnchor="middle"
            >
              {peakLevel}
            </SvgText>
          </Svg>
        </View>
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
  gasRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  gasDialCol: {
    flex: 1,
    alignItems: 'center',
  },
  gasBigValue: {
    fontSize: 20,
    fontWeight: '900',
    marginTop: -4,
  },
  gasSubLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  tierBarCol: {
    width: 108,
    alignItems: 'center',
  },
});
