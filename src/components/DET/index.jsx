import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import DETHome from './DETHome'
import Runner from './Runner'
import { typeById } from '../../lib/det/types'

// /det            the question-type menu
// /det/quick      the Quick Check
// /det/:type      a practice session; ?n=7 opens numbered set 7 for the types that have numbered sets
export default function DET({ results, addResult }) {
  const { type } = useParams()
  const [search] = useSearchParams()
  const navigate = useNavigate()

  if (!type) return <div className="app-container"><DETHome results={results} /></div>
  if (type !== 'quick' && !typeById(type)) return <Navigate to="/det" replace />

  const n = parseInt(search.get('n'), 10)
  const meta = typeById(type)
  const setIndex = meta?.count && Number.isFinite(n) && n >= 1 && n <= meta.count ? n - 1 : null

  return (
    <div className="app-container">
      <Runner key={`${type}:${setIndex ?? 'r'}`} typeId={type} setIndex={setIndex} addResult={addResult} onExit={() => navigate('/det')} />
    </div>
  )
}
