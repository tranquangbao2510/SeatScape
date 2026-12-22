import { APP_NAME } from './config'
import { HealthStatus } from './health/HealthStatus'

export function App() {
  return (
    <main>
      <h1>{APP_NAME}</h1>
      <HealthStatus />
    </main>
  )
}
