// Map decorations and the accessible office assembly entry button.
import styled from 'styled-components';
import { ASSEMBLY_MARK } from '../lib/assembly.ts';

// OfficeDecor sits 3px inside the room's 3px wall, so the mark's offsets are 6px less than ASSEMBLY_MARK's.
const INSIDE = 6;

export const AssemblePlay = styled.button`
  pointer-events: auto;
  min-height: 30px;
  padding: 3px 9px;
  border: 2px solid #665025;
  border-radius: 8px;
  background: #ffe6a3;
  color: #40394e;
  font: 900 11px/1.2 sans-serif;
  cursor: pointer;
  white-space: nowrap;
  &:hover {
    background: #b6f0d8;
  }
  &:focus-visible {
    outline: 3px solid #ff6f9f;
    outline-offset: 3px;
  }
`;
export const OfficeDecor = styled.div`
  position: absolute;
  inset: 3px;
  border: 3px solid #edbe58;
  border-radius: 16px;
  pointer-events: none;
  background: radial-gradient(ellipse at top, #ffe49a33, transparent 65%);
  &::before {
    content: '✦  ·  ✦  ·  ✦  ·  ✦  ·  ✦';
    position: absolute;
    top: 26px;
    left: 0;
    right: 0;
    color: #ad792a;
    text-align: center;
    letter-spacing: 6px;
    font-size: 15px;
  }
  &::after {
    content: '✦';
    position: absolute;
    /* Where ASSEMBLY_MARK says, which the wish bubble keeps clear of. */
    right: ${ASSEMBLY_MARK.right - INSIDE}px;
    top: ${ASSEMBLY_MARK.top - INSIDE}px;
    width: ${ASSEMBLY_MARK.size}px;
    height: ${ASSEMBLY_MARK.size}px;
    border: 2px solid #bf913c;
    border-radius: 50%;
    background: #fff2c6;
    color: #9b6b2e;
    text-align: center;
    font-size: 23px;
    line-height: 28px;
  }
`;
