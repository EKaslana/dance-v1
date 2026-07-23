import { useEffect, useState } from 'react'
import { parseService } from './service'
import type { HandPoseData, ParseResult } from './types'

export function useHandPoseData(result: ParseResult | null) {
  const [handPoseData, setHandPoseData] = useState<HandPoseData | null>(null)

  useEffect(() => {
    let isActive = true
    setHandPoseData(null)

    if (!result?.handPose) return () => { isActive = false }

    void parseService.getHandPose(result.taskId)
      .then((data) => {
        if (isActive) setHandPoseData(data)
      })
      .catch(() => {
        if (isActive) setHandPoseData(null)
      })

    return () => { isActive = false }
  }, [result?.handPose, result?.taskId])

  return handPoseData
}
