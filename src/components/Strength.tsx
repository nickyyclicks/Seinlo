export function Strength({ score, hot = false }: { score: number; hot?: boolean }) {
  const level = score >= 80 ? 3 : score >= 65 ? 2 : 1;
  return (
    <span
      className={`sn-strength${hot ? " sn-strength--hot" : ""}`}
      data-level={level}
      aria-label={`Score ${score} van 100`}
    >
      <span className="sn-strength__dots" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span className="sn-strength__score">{score}</span>
    </span>
  );
}
