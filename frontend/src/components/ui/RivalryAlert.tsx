import { useRivalry } from '../../store/rivalryFeed';

/** The current rivalry call-out ("you take the lead", "last round"…), under the top banner. */
export function RivalryAlert() {
  const alert = useRivalry((s) => s.alert);
  if (!alert) return null;
  return (
    <div
      key={alert.id}
      role="status"
      className="rival-alert rounded-full border px-5 py-1.5 font-display text-[15px] font-bold tracking-wide whitespace-nowrap backdrop-blur [text-shadow:0_1px_2px_#000]"
      style={{
        color: alert.color,
        borderColor: `${alert.color}66`,
        background: 'linear-gradient(180deg, rgba(12,13,22,.92), rgba(5,6,10,.85))',
        boxShadow: `0 0 26px -8px ${alert.color}`,
      }}
    >
      {alert.text}
    </div>
  );
}
