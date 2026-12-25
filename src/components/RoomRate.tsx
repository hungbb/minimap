// What an hour in a room earns, like "⭐10/h", on the room's name on both maps. Rooms that earn nothing show nothing.
import styled from 'styled-components';
import { pointsText, rateOf, type RoomRate as Rate } from '../../shared/points.ts';
import { theme } from '../styles/theme.ts';

const Tag = styled.span`
  flex: none;
  align-self: center;
  color: ${theme.inkSoft};
  font-size: .85em;
  font-weight: 700;
  line-height: inherit;
  white-space: nowrap;
`;

export function RoomRate({ rates, place }: { rates: Rate[]; place: string }) {
  const perHour = rateOf({ rates }, place);
  if (!perHour) return null;
  const words = `${pointsText(perHour)} an hour`;
  return (
    <Tag data-room-rate role="img" aria-label={words} title={words}>
      ⭐{perHour}/h
    </Tag>
  );
}
