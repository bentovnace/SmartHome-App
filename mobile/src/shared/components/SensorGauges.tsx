import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  G,
  Line,
  Path,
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
  const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

/**
 * Semi-Circular Temperature Instrument Dial (matches Humidity & Smoke/Gas arc style cleanly)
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
  const minT = -10;
  const maxT = 70;
  const clamped = Math.max(minT, Math.min(maxT, temperature));
  const needleAngle = 180 + ((clamped - minT) / (maxT - minT)) * 180;

  const cx = 86;
  const cy = 84;
  const r = 52;
  const tip = polarToCartesian(cx, cy, r - 8, needleAngle);
  const baseLeft = polarToCartesian(cx, cy, 4.5, needleAngle - 90);
  const baseRight = polarToCartesian(cx, cy, 4.5, needleAngle + 90);

  const statusMeta =
    fireAlertActive || temperature >= 57
      ? { label: 'Báo cháy!', color: '#EF4444', tint: '#FEE2E2' }
      : temperature >= 45
        ? { label: 'Cảnh báo', color: '#D97706', tint: '#FEF3C7' }
        : temperature >= 22
          ? { label: 'Thoải mái', color: '#0BB5AD', tint: '#E7F8F7' }
          : { label: 'Mát mẻ', color: '#0284C7', tint: '#E0F2FE' };

  return (
    <View
      style={[
        styles.bentoCard,
        compact && styles.bentoHalf,
        {
          backgroundColor: colors.surface,
          borderColor: fireAlertActive ? colors.error : colors.border,
        },
      ]}
    >
      <View style={styles.cardHeader}>
        <View style={[styles.badgeIcon, { backgroundColor: '#FEF3C7' }]}>
          <Ionicons name="thermometer-outline" size={15} color="#D97706" />
        </View>
        <Text style={[styles.cardTitle, { color: colors.textDark }]} numberOfLines={1}>
          Nhiệt độ
        </Text>
      </View>

      <View style={styles.dialCenterWrap}>
        <Svg width={compact ? 148 : 172} height={compact ? 92 : 102} viewBox="0 0 172 100">
          <SvgText x="22" y="16" fontSize="9.5" fontWeight="700" fill="#0284C7" textAnchor="middle">
            Mát
          </SvgText>
          <SvgText x="86" y="12" fontSize="9.5" fontWeight="800" fill="#0BB5AD" textAnchor="middle">
            Thoải mái
          </SvgText>
          <SvgText x="150" y="16" fontSize="9.5" fontWeight="700" fill="#EF4444" textAnchor="middle">
            Nóng
          </SvgText>

          {/* Cool -> Comfort -> Fire risk arc bands */}
          <Path d={describeArc(cx, cy, r, 180, 240)} stroke="#7DD3FC" strokeWidth="13" fill="none" />
          <Path d={describeArc(cx, cy, r, 240, 305)} stroke="#72D6CE" strokeWidth="13" fill="none" />
          <Path d={describeArc(cx, cy, r, 305, 336)} stroke="#FCD34D" strokeWidth="13" fill="none" />
          <Path d={describeArc(cx, cy, r, 336, 360)} stroke="#FCA5A5" strokeWidth="13" fill="none" />

          {[0, 20, 45, 60].map((val) => {
            const ang = 180 + ((val - minT) / (maxT - minT)) * 180;
            const p1 = polarToCartesian(cx, cy, r - 7, ang);
            const p2 = polarToCartesian(cx, cy, r - 11, ang);
            const lbl = polarToCartesian(cx, cy, r - 19, ang);
            return (
              <G key={val}>
                <Line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={colors.textMuted} strokeWidth="1" />
                <SvgText
                  x={lbl.x}
                  y={lbl.y + 3}
                  fontSize="8"
                  fontWeight="700"
                  fill={val >= 45 ? '#D97706' : colors.textMuted}
                  textAnchor="middle"
                >
                  {val}°
                </SvgText>
              </G>
            );
          })}

          <Path
            d={`M ${baseLeft.x.toFixed(2)} ${baseLeft.y.toFixed(2)} L ${tip.x.toFixed(2)} ${tip.y.toFixed(2)} L ${baseRight.x.toFixed(2)} ${baseRight.y.toFixed(2)} Z`}
            fill={colors.navy}
          />
          <Circle cx={cx} cy={cy} r="6.5" fill={colors.navy} />
          <Circle cx={cx} cy={cy} r="2.6" fill="#FFFFFF" />
        </Svg>

        <View style={styles.valueRow}>
          <Ionicons name="thermometer" size={16} color={statusMeta.color} />
          <Text
            style={[styles.dialBigValue, { color: colors.textDark }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {temperature.toFixed(1)}°C
          </Text>
        </View>
        <View style={[styles.statusChip, { backgroundColor: statusMeta.tint, marginTop: 4 }]}>
          <Text style={[styles.statusChipText, { color: statusMeta.color }]} numberOfLines={1}>
            {statusMeta.label}
          </Text>
        </View>
        <Text style={[styles.thresholdFoot, { color: colors.textMuted }]} numberOfLines={1}>
          Cảnh báo ≥45° • Cháy ≥57°
        </Text>
      </View>
    </View>
  );
}

/**
 * Semi-Circular Analog Hygrometer Dial (symmetric match with Temperature)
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
  const needleAngle = 180 + (clamped / 100) * 180;
  const cx = 86;
  const cy = 84;
  const r = 52;
  const tip = polarToCartesian(cx, cy, r - 8, needleAngle);
  const baseLeft = polarToCartesian(cx, cy, 4.5, needleAngle - 90);
  const baseRight = polarToCartesian(cx, cy, 4.5, needleAngle + 90);

  const comfortMeta =
    clamped < 35
      ? { label: 'Khô', color: '#D97706', tint: '#FEF3C7' }
      : clamped <= 70
        ? { label: 'Thoải mái', color: '#0BB5AD', tint: '#E7F8F7' }
        : { label: 'Ẩm ướt', color: '#0284C7', tint: '#E0F2FE' };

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

      <View style={styles.dialCenterWrap}>
        <Svg width={compact ? 148 : 172} height={compact ? 92 : 102} viewBox="0 0 172 100">
          <SvgText x="22" y="16" fontSize="9.5" fontWeight="700" fill={colors.textMuted} textAnchor="middle">
            Khô
          </SvgText>
          <SvgText x="86" y="12" fontSize="9.5" fontWeight="800" fill="#0BB5AD" textAnchor="middle">
            Thoải mái
          </SvgText>
          <SvgText x="150" y="16" fontSize="9.5" fontWeight="700" fill="#0284C7" textAnchor="middle">
            Ẩm
          </SvgText>

          <Path d={describeArc(cx, cy, r, 180, 240)} stroke="#DFA8B4" strokeWidth="13" fill="none" />
          <Path d={describeArc(cx, cy, r, 240, 305)} stroke="#72D6CE" strokeWidth="13" fill="none" />
          <Path d={describeArc(cx, cy, r, 305, 360)} stroke="#AFC5E8" strokeWidth="13" fill="none" />

          {[20, 40, 60, 80].map((val) => {
            const ang = 180 + (val / 100) * 180;
            const p1 = polarToCartesian(cx, cy, r - 7, ang);
            const p2 = polarToCartesian(cx, cy, r - 11, ang);
            const lbl = polarToCartesian(cx, cy, r - 19, ang);
            return (
              <G key={val}>
                <Line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={colors.textMuted} strokeWidth="1" />
                <SvgText
                  x={lbl.x}
                  y={lbl.y + 3}
                  fontSize="8"
                  fontWeight="700"
                  fill={colors.textMuted}
                  textAnchor="middle"
                >
                  {val}
                </SvgText>
              </G>
            );
          })}

          <Path
            d={`M ${baseLeft.x.toFixed(2)} ${baseLeft.y.toFixed(2)} L ${tip.x.toFixed(2)} ${tip.y.toFixed(2)} L ${baseRight.x.toFixed(2)} ${baseRight.y.toFixed(2)} Z`}
            fill={colors.navy}
          />
          <Circle cx={cx} cy={cy} r="6.5" fill={colors.navy} />
          <Circle cx={cx} cy={cy} r="2.6" fill="#FFFFFF" />
        </Svg>

        <View style={styles.valueRow}>
          <Ionicons name="water" size={16} color="#0284C7" />
          <Text
            style={[styles.dialBigValue, { color: colors.textDark }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {clamped.toFixed(1)}%
          </Text>
        </View>
        <View style={[styles.statusChip, { backgroundColor: comfortMeta.tint, marginTop: 4 }]}>
          <Text style={[styles.statusChipText, { color: comfortMeta.color }]} numberOfLines={1}>
            {comfortMeta.label}
          </Text>
        </View>
        <Text style={[styles.thresholdFoot, { color: colors.textMuted }]} numberOfLines={1}>
          Lý tưởng: 35% – 70%
        </Text>
      </View>
    </View>
  );
}

function SingleMqDialGauge({
  title,
  subtitle,
  icon,
  iconTint,
  iconColor,
  level,
  alarmState,
  warmupRemainingSec = 0,
  sensorFault = false,
  flameDetected = false,
  fireAlertActive,
  compact = true,
}: {
  title: string;
  subtitle: string;
  icon: 'cloud-outline' | 'flame-outline';
  iconTint: string;
  iconColor: string;
  level: number;
  alarmState?: string;
  warmupRemainingSec?: number;
  sensorFault?: boolean;
  flameDetected?: boolean;
  fireAlertActive?: boolean;
  compact?: boolean;
}) {
  const colors = useColors();
  const maxLevel = 500;
  const clamped = Math.max(0, Math.min(maxLevel, level));
  const needleAngle = 180 + (clamped / maxLevel) * 180;
  const cx = 86;
  const cy = 84;
  const r = 52;
  const tip = polarToCartesian(cx, cy, r - 8, needleAngle);
  const baseLeft = polarToCartesian(cx, cy, 4.5, needleAngle - 90);
  const baseRight = polarToCartesian(cx, cy, 4.5, needleAngle + 90);

  const isDanger =
    !sensorFault &&
    warmupRemainingSec <= 0 &&
    (level >= 200 ||
      flameDetected ||
      (fireAlertActive &&
        ((title === 'Khói' && alarmState !== 'ALARM_GAS') ||
          (title === 'Khí Gas' && alarmState === 'ALARM_GAS'))));

  const tierInfo = sensorFault
    ? { label: 'Lỗi cảm biến', color: '#D97706', tint: '#FEF3C7' }
    : warmupRemainingSec > 0
      ? { label: `Làm nóng ${warmupRemainingSec}s`, color: '#0284C7', tint: '#E0F2FE' }
      : isDanger
        ? { label: 'Nguy hiểm', color: '#EF4444', tint: '#FEE2E2' }
        : level >= 120
          ? { label: 'Cảnh báo', color: '#D97706', tint: '#FEF3C7' }
          : { label: 'An toàn', color: '#0BB5AD', tint: '#E7F8F7' };

  return (
    <View
      style={[
        styles.bentoCard,
        compact && styles.bentoHalf,
        {
          backgroundColor: colors.surface,
          borderColor: isDanger ? colors.error : sensorFault ? '#F59E0B' : colors.border,
        },
      ]}
    >
      <View style={styles.cardHeader}>
        <View style={[styles.badgeIcon, { backgroundColor: isDanger ? '#FEE2E2' : iconTint }]}>
          <Ionicons
            name={isDanger ? 'flame' : sensorFault ? 'alert-circle' : icon}
            size={15}
            color={isDanger ? '#EF4444' : iconColor}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.cardTitle, { color: colors.textDark }]} numberOfLines={1}>
            {title}
          </Text>
          <Text style={[styles.cardSubHint, { color: colors.textMuted }]} numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
      </View>

      <View style={styles.dialCenterWrap}>
        <Svg width={compact ? 148 : 172} height={compact ? 92 : 102} viewBox="0 0 172 100">
          <SvgText x="24" y="16" fontSize="9.5" fontWeight="700" fill="#0BB5AD" textAnchor="middle">
            Thấp
          </SvgText>
          <SvgText x="86" y="12" fontSize="9.5" fontWeight="800" fill="#D97706" textAnchor="middle">
            Vừa
          </SvgText>
          <SvgText x="148" y="16" fontSize="9.5" fontWeight="700" fill="#EF4444" textAnchor="middle">
            Nguy
          </SvgText>

          <Path d={describeArc(cx, cy, r, 180, 223)} stroke="#72D6CE" strokeWidth="13" fill="none" />
          <Path d={describeArc(cx, cy, r, 223, 252)} stroke="#FCD34D" strokeWidth="13" fill="none" />
          <Path d={describeArc(cx, cy, r, 252, 360)} stroke="#FCA5A5" strokeWidth="13" fill="none" />

          {[0, 120, 200, 350].map((tick) => {
            const ang = 180 + (tick / maxLevel) * 180;
            const p1 = polarToCartesian(cx, cy, r - 7, ang);
            const p2 = polarToCartesian(cx, cy, r - 11, ang);
            const lbl = polarToCartesian(cx, cy, r - 19, ang);
            return (
              <G key={tick}>
                <Line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={colors.textMuted} strokeWidth="1" />
                <SvgText
                  x={lbl.x}
                  y={lbl.y + 3}
                  fontSize="8"
                  fontWeight="700"
                  fill={tick >= 200 ? '#EF4444' : tick >= 120 ? '#D97706' : colors.textMuted}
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
          <Circle cx={cx} cy={cy} r="6.5" fill={colors.navy} />
          <Circle cx={cx} cy={cy} r="2.6" fill="#FFFFFF" />
        </Svg>

        <View style={styles.valueRow}>
          <Ionicons
            name={title === 'Khói' ? 'cloud' : 'flame'}
            size={15}
            color={tierInfo.color}
          />
          <Text
            style={[styles.dialBigValue, { color: colors.textDark }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {level} / 500
          </Text>
        </View>
        <View style={[styles.statusChip, { backgroundColor: tierInfo.tint, marginTop: 4 }]}>
          <Text style={[styles.statusChipText, { color: tierInfo.color }]} numberOfLines={1}>
            {tierInfo.label}
          </Text>
        </View>
        <Text style={[styles.thresholdFoot, { color: colors.textMuted }]} numberOfLines={1}>
          Cảnh báo ≥120 • Nguy hiểm ≥200
        </Text>
      </View>
    </View>
  );
}

/**
 * Split Smoke (MQ-135) & Gas (MQ-2) Semi-Circular Instrument Dials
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
  return (
    <View style={styles.splitContainer}>
      <SingleMqDialGauge
        title="Khói"
        subtitle="MQ-135 (0–500)"
        icon="cloud-outline"
        iconTint="#E0F2FE"
        iconColor="#0284C7"
        level={smokeLevel}
        alarmState={alarmState}
        warmupRemainingSec={warmupRemainingSec}
        sensorFault={sensorFault}
        flameDetected={flameDetected}
        fireAlertActive={fireAlertActive}
        compact
      />
      <SingleMqDialGauge
        title="Khí Gas"
        subtitle="MQ-2 (0–500)"
        icon="flame-outline"
        iconTint="#FEF3C7"
        iconColor="#D97706"
        level={gasLevel}
        alarmState={alarmState}
        warmupRemainingSec={warmupRemainingSec}
        sensorFault={sensorFault}
        flameDetected={false}
        fireAlertActive={fireAlertActive}
        compact
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bentoCard: {
    borderRadius: 22,
    padding: 13,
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
  cardSubHint: {
    fontSize: 9.5,
    fontWeight: '600',
  },
  splitContainer: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  dialCenterWrap: {
    alignItems: 'center',
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: -4,
  },
  dialBigValue: {
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  thresholdFoot: {
    fontSize: 9.5,
    fontWeight: '600',
    marginTop: 5,
    textAlign: 'center',
  },
  statusChip: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 99,
  },
  statusChipText: {
    fontSize: 10.5,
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
    fontSize: 19,
    fontWeight: '900',
    marginTop: -4,
  },
  gasSplitRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 6,
  },
  gasSplitChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  gasSubLabel: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  tierBarCol: {
    width: 104,
    alignItems: 'center',
  },
});
