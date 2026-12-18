import { Routes, Route, Navigate } from 'react-router-dom'
import Learn from './Learn'
import Runner from './Runner'
import Unlock from './Unlock'
import AdBreak from './AdBreak'

// Everything under /learn. It loads when a student first opens Learn, so none of it is part of the first page load.
//   /learn                         the path
//   /learn/lesson/:id              a lesson
//   /learn/challenge/:unit         a unit challenge (also how a student tests out of a unit)
//   /learn/review/:lesson/:stage   a spaced review
//   /learn/fix/:concept            weak-spot practice
//   /learn/unlock                  the one-time payment that opens the units after the free one (also where a payment comes back to)
//   /learn/ad/:unit                the short ad before a new unit, when the owner has ads on (docs/ADS.md)
// Props (from App): rows (the student's results and waiting lessons), ready, addResult, learn (the waiting-lessons queue), todayKey,
// unlock (what the server says about payments: src/lib/unlockApi.js).
export default function LearnArea(props) {
  return (
    <Routes>
      <Route index element={<Learn {...props} />} />
      <Route path="lesson/:id" element={<Runner kind="lesson" {...props} />} />
      <Route path="challenge/:unit" element={<Runner kind="challenge" {...props} />} />
      <Route path="review/:lesson/:stage" element={<Runner kind="review" {...props} />} />
      <Route path="fix/:concept" element={<Runner kind="fix" {...props} />} />
      <Route path="unlock" element={<Unlock {...props} />} />
      <Route path="ad/:unit" element={<AdBreak {...props} />} />
      <Route path="*" element={<Navigate to="/learn" replace />} />
    </Routes>
  )
}
