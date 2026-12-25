// The part of a person's card that shows their reward points and what they have earned today, which
// is added to their balance when office hours end.
import styled from 'styled-components';
import { pointsText, type PointsView } from '../../shared/points.ts';
import type { AuthResult, TeamUser } from '../../shared/types.ts';
import { theme } from '../styles/theme.ts';

const Box = styled.div`
  margin: 9px 0 0;
  padding: 8px 10px;
  border: ${theme.thinLine};
  border-radius: 12px;
  background: ${theme.hover};

  strong { font-size: 16px; white-space: nowrap; }
  p { margin: 4px 0 0; font-size: 14px; }
`;

const Today = styled.span`
  color: ${theme.inkSoft};
  font-weight: 700;
  white-space: nowrap;
`;

interface CardPointsProps {
  user: TeamUser;
  points: PointsView | null;
  /** The person logged in on this browser, who also gets links on their own card. */
  login: AuthResult | null;
}

export function CardPoints({ user, points, login }: CardPointsProps) {
  const own = login?.username === user.username;

  const line = points?.board.find((l) => l.username === user.username);
  // Rates and a penalty of 0 is how the admin turns points off.
  const off = points && points.settings.rates.every((r) => !r.perHour) && !points.settings.missPenalty;
  if (!points || off || !line || !user.claimed) return null;

  return (
    <Box>
      <strong>⭐ {pointsText(line.balance)}</strong>
      {line.pending > 0 && <Today> · +{line.pending} today</Today>}
      {own && line.pending > 0 && <p>Added to your balance at {points.settings.end}.</p>}
      {own && (
        <p>
          <a href="/points">Reward points</a> · <a href="/shop">Marketplace</a>
        </p>
      )}
    </Box>
  );
}
