import React from 'react';

interface SpellingDiffProps {
  submitted: string;
  target: string;
}

type DiffOp =
  | { type: 'match'; char: string }
  | { type: 'sub'; got: string; expected: string }
  | { type: 'ins'; got: string }
  | { type: 'del'; expected: string };

/**
 * Computes a minimal Levenshtein alignment between the player's attempt
 * and the target spelling so missed letters stand out immediately.
 */
function alignSpelling(rawGot: string, rawExpected: string): DiffOp[] {
  const a = rawGot.toUpperCase();
  const b = rawExpected.toUpperCase();
  const m = a.length;
  const n = b.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (a[i - 1] === b[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = 1 + Math.min(dp[i - 1][j - 1], dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const ops: DiffOp[] = [];
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && a[i - 1] === b[j - 1]) {
      ops.push({ type: 'match', char: a[i - 1] });
      i -= 1;
      j -= 1;
    } else if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + 1) {
      ops.push({ type: 'sub', got: a[i - 1], expected: b[j - 1] });
      i -= 1;
      j -= 1;
    } else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
      ops.push({ type: 'ins', got: a[i - 1] });
      i -= 1;
    } else {
      ops.push({ type: 'del', expected: b[j - 1] });
      j -= 1;
    }
  }

  ops.reverse();
  return ops;
}

export const SpellingDiff: React.FC<SpellingDiffProps> = ({ submitted, target }) => {
  const cleanSubmitted = submitted.trim();
  const ops = alignSpelling(cleanSubmitted, target.trim());

  return (
    <div className="spelling-diff" aria-label={`You typed ${cleanSubmitted || 'nothing'}, correct spelling is ${target}`}>
      <div className="diff-row">
        <span className="diff-label">YOU</span>
        <div className="diff-tiles">
          {cleanSubmitted.length === 0 ? (
            <span className="diff-empty">(no answer)</span>
          ) : (
            ops.map((op, idx) => {
              if (op.type === 'match') {
                return (
                  <span key={idx} className="diff-tile match">
                    {op.char}
                  </span>
                );
              }
              if (op.type === 'sub') {
                return (
                  <span key={idx} className="diff-tile wrong">
                    {op.got}
                  </span>
                );
              }
              if (op.type === 'ins') {
                return (
                  <span key={idx} className="diff-tile extra">
                    {op.got}
                  </span>
                );
              }
              return (
                <span key={idx} className="diff-tile gap" aria-hidden="true">
                  ·
                </span>
              );
            })
          )}
        </div>
      </div>

      <div className="diff-row">
        <span className="diff-label correct">WORD</span>
        <div className="diff-tiles">
          {ops.map((op, idx) => {
            if (op.type === 'match') {
              return (
                <span key={idx} className="diff-tile match">
                  {op.char}
                </span>
              );
            }
            if (op.type === 'sub' || op.type === 'del') {
              return (
                <span key={idx} className="diff-tile fix">
                  {op.expected}
                </span>
              );
            }
            return null;
          })}
        </div>
      </div>
    </div>
  );
};
