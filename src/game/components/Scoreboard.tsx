import type { RosterEntry } from '../multiplayer/GameConnection.ts';

interface ScoreboardProps {
  you: { name: string; score: number; lives: number; level: number; finished: boolean };
  others: RosterEntry[];
}

/** Room game scores and levels, top right of the world (spec §7 `Scoreboard`). */
export default function Scoreboard({ you, others }: ScoreboardProps) {
  const rows = [
    {
      id: 'you',
      name: `${you.name} (you)`,
      score: you.score,
      lives: you.lives,
      level: you.level,
      finished: you.finished,
      color: null as number | null,
    },
    ...others.map((o) => ({ ...o, color: o.color as number | null })),
  ].sort((a, b) => b.level - a.level || b.score - a.score);

  return (
    <ol className="scoreboard" aria-label="Scores">
      {rows.map((row) => (
        <li
          key={row.id}
          className={`scoreboard__row ${row.lives <= 0 ? 'scoreboard__row--out' : ''}`}
        >
          <span
            className={`scoreboard__dot ${row.color === null ? 'scoreboard__dot--you' : ''}`}
            data-color={row.color ?? undefined}
          />
          <span className="scoreboard__name">{row.name}</span>
          <span className="scoreboard__level">{row.finished ? '✓' : `L${row.level}`}</span>
          <span className="scoreboard__score">{row.score}</span>
          <span className="scoreboard__lives" aria-label={`${row.lives} lives`}>
            {row.lives > 0 ? `♥${row.lives}` : 'out'}
          </span>
        </li>
      ))}
    </ol>
  );
}
