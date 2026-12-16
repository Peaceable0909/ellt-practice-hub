import { Routes, Route, Navigate } from 'react-router-dom'
import Learn from './Learn'
import Runner from './Runner'

// Everything under /learn. It loads when a student first opens Learn, so none of it is part of the first page load.
//   /learn                         the path
//   /learn/lesson/:id              a lesson
//   /learn/challenge/:unit         a unit challenge (also how a student tests out of a unit)
//   /learn/review/:lesson/:stage   a spaced review
//   /learn/fix/:concept            weak-spot practice
// Props (from App): rows (the student's results and waiting lessons), ready, addResult, learn (the waiting-lessons queue), todayKey.
export default function LearnArea(props) {
  return (
    <Routes>
      <Route index element={<Learn {...props} />} />
      <Route path="lesson/:id" element={<Runner kind="lesson" {...props} />} />
      <Route path="challenge/:unit" element={<Runner kind="challenge" {...props} />} />
      <Route path="review/:lesson/:stage" element={<Runner kind="review" {...props} />} />
      <Route path="fix/:concept" element={<Runner kind="fix" {...props} />} />
      <Route path="*" element={<Navigate to="/learn" replace />} />
    </Routes>
  )
}
