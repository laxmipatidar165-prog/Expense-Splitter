import { toPaise, splitEqual, splitExact, splitPercentage } from './src/splits.js'

console.log(toPaise('100.50'), toPaise('7'), toPaise('abc'))
// expect 10050 700 null

console.log(splitEqual(10000, ['a', 'b', 'c']))
// expect 3334, 3333, 3333

console.log(splitExact(10000, [
  { user_id: 'a', share_paise: 7000 },
  { user_id: 'b', share_paise: 3000 },
]))

console.log(splitPercentage(10000, [
  { user_id: 'a', hundredths: 3333 },
  { user_id: 'b', hundredths: 3333 },
  { user_id: 'c', hundredths: 3334 },
]))
