// New Year's Eve and the first of January: when the countdown, the fireworks and the present
// boxes run, what a present may hold and the wishes inside. The server and the browser share it.
// Everything goes by Vietnam's clock (UTC+7, no daylight saving), whatever a screen or a server
// is set to, so midnight is the same moment for everyone.

const HOUR = 3_600_000;
const MINUTE = 60_000;
/** Vietnam is this far ahead of UTC, all year. */
const VIETNAM = 7 * HOUR;

/** The calendar day in Vietnam, YYYY-MM-DD. */
export function vietnamDay(at: Date): string {
  return new Date(at.getTime() + VIETNAM).toISOString().slice(0, 10);
}

/** The instant `year` begins in Vietnam, in milliseconds. */
export function newYearAt(year: number): number {
  return Date.UTC(year, 0, 1) - VIETNAM;
}

/** The new year whose party `at` is nearest to: this year's until July, then the next one's. */
export function partyYear(at: Date): number {
  const local = new Date(at.getTime() + VIETNAM);
  return local.getUTCFullYear() + (local.getUTCMonth() >= 6 ? 1 : 0);
}

/** The countdown clock shows for this long before midnight. */
export const COUNTDOWN_MS = HOUR;
/** The ball slides down its pole for the last minute. */
export const BALL_DROP_MS = MINUTE;
/** Presents fall, and can be opened, for this long after midnight. */
export const PRESENTS_MS = 15 * MINUTE;
/** The fireworks go on until the first of January ends. */
export const PARTY_MS = 24 * HOUR;

/**
 * `countdown`: the last hour of the old year. `full`: the first 15 minutes, and the first minute
 * of every hour after, at full power. `waves`: the rest of the first of January, calmer.
 */
export type PartyPhase = 'none' | 'countdown' | 'full' | 'waves';

export function partyPhase(at: Date): PartyPhase {
  const since = at.getTime() - newYearAt(partyYear(at));
  if (since < -COUNTDOWN_MS || since >= PARTY_MS) return 'none';
  if (since < 0) return 'countdown';
  return since < PRESENTS_MS || since % HOUR < MINUTE ? 'full' : 'waves';
}

/** Whether it is the first 15 minutes of the year, the height of the party. */
export function isMidnightParty(at: Date): boolean {
  const since = at.getTime() - newYearAt(partyYear(at));
  return since >= 0 && since < PRESENTS_MS;
}

/** How far the ball has slid down its pole: 0 at the top, 1 once it has landed. */
export function ballDrop(at: Date): number {
  const left = newYearAt(partyYear(at)) - at.getTime();
  // From July the next party's ball waits at the top; nobody sees it until the countdown.
  return Math.min(1, Math.max(0, 1 - left / BALL_DROP_MS));
}

// ---- Presents ----------------------------------------------------------------------------------

/**
 * The years with presents. The fireworks come back every year, but giving points away is the
 * team's decision each time: add a year here to do it again.
 */
export const PRESENT_YEARS: readonly number[] = [2027];

export const PRESENT_MIN = 500;
export const PRESENT_MAX = 1000;

/** Whether presents can be opened at `at`: the first 15 minutes of a year that has them. */
export function presentsOpen(at: Date): boolean {
  return isMidnightParty(at) && PRESENT_YEARS.includes(partyYear(at));
}

/** What someone found in their box. */
export interface Present {
  points: number;
  wish: string;
}

/** GET /api/newyear: the server's clock, so a screen whose own clock is off still counts down right. */
export interface NewYearView {
  now: string;
}

/** GET /api/newyear/me and POST /api/newyear/open: what the person who asks found, or null before they open one. */
export interface NewYearMe {
  present: Present | null;
}

/** The longest wish that may be stored or restored. */
export const MAX_PRESENT_WISH = 200;

/** The jokes in the boxes: mostly Vietnamese, some English, all fine to read out at the office. */
export const PRESENT_WISHES: readonly string[] = [
  'Chúc bạn năm mới code chạy ngay lần đầu, và hiểu được vì sao nó chạy.',
  'Tiền vào như nước sông Đà, tiền ra nhỏ giọt như cà phê phin.',
  'Ét o ét! Năm cũ hết cứu rồi, nhưng năm nay thì còn cứu được.',
  'Chúc bạn họp ít, lương nhiều, wifi mạnh, điều hòa vừa đủ lạnh.',
  'Ơ mây zing, gút chóp! Một cú click bằng cả tuần đi làm.',
  'Chúc bạn ăn không mập, ngủ không mơ thấy deadline.',
  'Điểm này không đổi được ra tiền mặt. Kế toán có hỏi thì bảo mèo văn phòng đưa.',
  'Chúc bạn deploy chiều thứ Sáu mà tối vẫn ngủ ngon.',
  'Năm mới bớt "để mai tính", thêm "xong từ hôm qua".',
  'Chúc bạn deadline dí không kịp, vì bạn chạy nhanh quá.',
  'Chúc bạn mở tủ lạnh lúc nào cũng còn đồ ăn, mở ví lúc nào cũng còn tiền.',
  'Năm nay không ai hỏi "bao giờ lấy chồng, lấy vợ". Có hỏi thì gửi hóa đơn.',
  'Chúc bạn đặt trà sữa luôn được freeship và không bị quên trân châu.',
  'Vũ trụ gửi tín hiệu: hôm nay bạn được phép ngủ nướng.',
  'Chúc bạn kẹt xe thì ít, kẹt tiền thì không.',
  'Năm mới tăng lương, tăng tuổi thọ, chỉ không tăng cân.',
  'Chúc sếp vui. Sếp vui thì cả nhà cùng vui.',
  'Xu cà na năm cũ để lại năm cũ. Năm nay chỉ nhận xu vàng.',
  'Chúc bạn "xong 90%" là xong thật, chứ không phải còn 90% nữa.',
  'Mãi mận, mãi keo, mãi không dính bug.',
  'Chúc bạn gập laptop đúng 5 giờ chiều mà lòng không gợn sóng.',
  'Chúc máy in chạy ngay lần đầu. Ước mơ thì phải lớn chứ!',
  'Tập gym năm nay chắc chắn đi đủ. Đi đủ một buổi cũng là đủ.',
  'Chúc bạn hết pin thì gặp sạc, hết tiền thì gặp lương.',
  'Trộm vía, năm nay tài khoản của bạn trông mập mạp hẳn ra.',
  'Bạn không lười, bạn đang ở chế độ tiết kiệm pin. Năm mới sạc đầy nhé!',
  'Chúc mọi tin nhắn "em ơi" của sếp đều kết thúc bằng "làm tốt lắm".',
  'Hộp này vốn định đựng bug, nhưng bug hết hàng nên đành đựng điểm.',
  'Chúc bạn cả năm bình yên như group chat lúc hỏi "ai trả tiền trà sữa?".',
  'Năm mới, mình vẫn thế, nhưng số dư thì khác rồi nha.',
  'New year, same bugs. But now they are features.',
  'Your New Year resolution is still 1080p. Upgrade planned for Q3.',
  '404: bad luck not found.',
  'May your coffee be strong and your Mondays be short.',
  'This meeting could have been a present. Oh wait, it is one.',
  'May your code compile and your leftovers survive the office fridge.',
  'Achievement unlocked: you clicked a box and called it cardio.',
  'You are now rich in points. Please remember us little people.',
  'May nobody ever say "quick question" to you at 4:59 PM.',
  'Error: too much luck. Please open one box at a time.',
];

/** A share from 0 up to 1 (never 1) turned into the points in a box, every whole number equally likely. */
export function presentPoints(share: number): number {
  return PRESENT_MIN + Math.floor(share * (PRESENT_MAX - PRESENT_MIN + 1));
}

/** A wish for the next box: one nobody has had yet while there are any left. */
export function presentWish(share: number, used: Iterable<string>): string {
  const taken = new Set(used);
  const left = PRESENT_WISHES.filter((wish) => !taken.has(wish));
  const from = left.length ? left : PRESENT_WISHES;
  return from[Math.floor(share * from.length)]!;
}
