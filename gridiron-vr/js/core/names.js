// Random fictional player names (no three.js dependency, so the sim can run in Node tests).
const FN = ['J.', 'M.', 'D.', 'T.', 'K.', 'A.', 'R.', 'C.', 'L.', 'B.', 'S.', 'E.', 'P.', 'G.', 'N.', 'O.'];
const LN = ['Vance', 'Holloway', 'Pryor', 'Mendez', 'Okoye', 'Barrett', 'Fuller', 'Castillo', 'Whitaker', 'Dunn', 'Akers', 'Moreau', 'Lindqvist', 'Tatum', 'Booker', 'Ramsey', 'Quinlan', 'Petrov', 'Agnew', 'Strickland', 'Navarro', 'Ellison', 'Kane', 'Ward', 'Bishop', 'Coleman', 'Ferris', 'Jett', 'Mabry', 'Royce'];
export function randomName() { return FN[Math.floor(Math.random() * FN.length)] + ' ' + LN[Math.floor(Math.random() * LN.length)]; }
