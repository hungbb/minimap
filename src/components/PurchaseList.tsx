// Someone's latest purchases from the shop, on the shop and points pages.
import styled from 'styled-components';
import { foodOf } from '../../shared/pet.ts';
import { itemOf, type Purchase } from '../../shared/shop.ts';
import { theme } from '../styles/theme.ts';

const List = styled.ul`
  margin: 6px 0 0;
  padding: 0;
  list-style: none;
  font-size: 14px;

  li { display: flex; justify-content: space-between; gap: 8px; padding: 3px 0; border-bottom: ${theme.dashedLine}; }
`;

const nameOf = (id: string) => (id.startsWith('food.') ? foodOf(id.slice(5)) : itemOf(id))?.name ?? 'Something';

export function PurchaseList({ purchases }: { purchases: Purchase[] }) {
  return (
    <List>
      {purchases.map((p, i) => (
        <li key={i}>
          <span>{p.quantity > 1 ? `${p.quantity} × ` : ''}{nameOf(p.item)}</span>
          <span>−{p.paid}</span>
        </li>
      ))}
    </List>
  );
}
