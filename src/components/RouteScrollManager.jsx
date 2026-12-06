import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

function RouteScrollManager() {
  const { pathname, hash } = useLocation()

  useEffect(() => {
    if (hash) {
      let targetId = hash.slice(1)
      try { targetId = decodeURIComponent(targetId) } catch { /* keep the original hash */ }
      const target = document.getElementById(targetId)
      if (target) {
        target.scrollIntoView()
        return
      }
    }
    window.scrollTo(0, 0)
  }, [pathname, hash])

  return null
}

export default RouteScrollManager
