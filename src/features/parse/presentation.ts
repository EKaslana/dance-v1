type DisplayVariant = 'generic' | 'task' | 'result'

const internalUploadTitlePattern = /^(?:frontend|backend|probe|upload|test)(?:[-_\s].*)?$/i

function isOpaqueVideoTitle(title: string) {
  const normalized = title.trim()

  if (!normalized) {
    return true
  }

  const compact = normalized.replace(/[\s_-]/g, '')

  if (/^\d{8,}$/.test(compact)) {
    return true
  }

  if (!/[\u4e00-\u9fff]/.test(normalized) && !/\s/.test(normalized) && compact.length >= 18) {
    return true
  }

  return false
}

export function getReadableVideoTitle(title: string, style: string, variant: DisplayVariant = 'generic') {
  const normalized = title.trim()

  if (internalUploadTitlePattern.test(normalized)) {
    return '本地上传舞蹈视频'
  }

  if (!isOpaqueVideoTitle(normalized)) {
    return normalized
  }

  if (variant === 'task') {
    return `${style} 解析任务`
  }

  if (variant === 'result') {
    return `${style} 解析结果`
  }

  return `${style} 舞蹈`
}
