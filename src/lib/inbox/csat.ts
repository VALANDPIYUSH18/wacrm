/**
 * Parse a 1-5 CSAT rating from a customer's reply.
 * Accepts: "5", "4/5", "5 stars", "3 - good", "Rating: 4".
 * Rejects numbers outside 1..5 or multi-digit numbers like "10" or "500".
 */
export function parseCsatReply(
  text: string
): { rating: number; feedback: string | null } | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  // Standalone or leading rating like "5", "4/5", "5 stars", "4 - quick help", "3 stars - okay"
  const leadMatch =
    /^([1-5])(?:\s*\/\s*5)?(?:\s*(?:stars?|⭐|★))?(?:\s*[-–:]\s*(.+)|\s+(.+))?$/i.exec(
      trimmed
    );
  if (leadMatch) {
    const rating = Number(leadMatch[1]);
    const rest = (leadMatch[2] || leadMatch[3] || '').trim();
    // Avoid capturing phone numbers or prices like "500" or "5pm"
    if (/^[a-z0-9]/i.test(trimmed.slice(1)) && !/^\s*(\/\s*5|stars?|⭐|★|-|–|:|\s)/i.test(trimmed.slice(1))) {
      return null;
    }
    if (rest && /^\d/.test(rest)) return null;
    return { rating, feedback: rest || null };
  }

  return null;
}

export interface CsatSummary {
  totalResponses: number;
  averageRating: number | null;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
}

export function summarizeCsat(ratings: number[]): CsatSummary {
  const distribution: Record<1 | 2 | 3 | 4 | 5, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };
  let sum = 0;
  let valid = 0;
  for (const r of ratings) {
    if (r >= 1 && r <= 5 && Number.isInteger(r)) {
      distribution[r as 1 | 2 | 3 | 4 | 5] += 1;
      sum += r;
      valid += 1;
    }
  }
  return {
    totalResponses: valid,
    averageRating: valid > 0 ? Number((sum / valid).toFixed(2)) : null,
    distribution,
  };
}
