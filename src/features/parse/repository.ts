import {
  createParseTask as createMockTask,
  getParseResult as getMockResult,
  getParseTask as getMockTask,
  getParseTasks as getMockTasks,
  retryParseTask as retryMockTask,
} from './store'
import type {
  CreateParseTaskInput,
  ParseResult,
  ParseTask,
} from './types'
import { isApiError, isParseResult, isParseTask } from './validation'

export interface ParseRepository {
  createTask(input: CreateParseTaskInput): Promise<ParseTask>
  listTasks(): Promise<ParseTask[]>
  getTask(taskId: string): Promise<ParseTask>
  getResult(taskId: string): Promise<ParseResult>
  retryTask?(taskId: string): Promise<ParseTask>
}

export class ParseRepositoryError extends Error {
  readonly code: string
  readonly details?: Record<string, unknown>
  readonly status?: number

  constructor(
    code: string,
    message: string,
    options: { details?: Record<string, unknown>; status?: number } = {},
  ) {
    super(message)
    this.name = 'ParseRepositoryError'
    this.code = code
    this.details = options.details
    this.status = options.status
  }
}

function missingTaskError(taskId: string) {
  return new ParseRepositoryError('TASK_NOT_FOUND', `未找到解析任务 ${taskId}。`, {
    details: { taskId },
    status: 404,
  })
}

function assertCreateTaskInput(input: CreateParseTaskInput) {
  const file = 'file' in input ? input.file : undefined
  const inputUrl = 'inputUrl' in input ? input.inputUrl?.trim() : undefined

  if (Boolean(file) === Boolean(inputUrl)) {
    throw new ParseRepositoryError(
      'INVALID_INPUT',
      '创建解析任务时必须且只能提供一个视频文件或视频链接。',
    )
  }
}

export function createParseTaskFormData(input: CreateParseTaskInput) {
  assertCreateTaskInput(input)
  const formData = new FormData()

  if ('file' in input && input.file) {
    formData.append('file', input.file, input.file.name)
  } else if ('inputUrl' in input && input.inputUrl) {
    formData.append('inputUrl', input.inputUrl.trim())
  }

  const title = input.title?.trim()
  if (title) formData.append('title', title)

  return formData
}

export function createParseTaskRequest(input: CreateParseTaskInput): RequestInit {
  return {
    method: 'POST',
    body: createParseTaskFormData(input),
  }
}

const mockRepository: ParseRepository = {
  async createTask(input) {
    assertCreateTaskInput(input)
    return createMockTask(input)
  },

  async listTasks() {
    return getMockTasks()
  },

  async getTask(taskId) {
    const task = getMockTask(taskId)
    if (!task) throw missingTaskError(taskId)
    return task
  },

  async getResult(taskId) {
    const result = getMockResult(taskId)
    if (result) return result

    const task = getMockTask(taskId)
    if (!task) throw missingTaskError(taskId)
    if (task.status === 'failed') {
      throw new ParseRepositoryError('TASK_FAILED', task.errorMessage ?? '解析任务失败。', {
        details: { taskId },
        status: 409,
      })
    }

    throw new ParseRepositoryError('TASK_NOT_COMPLETED', '解析结果尚未生成。', {
      details: { taskId },
      status: 409,
    })
  },

  async retryTask(taskId) {
    const task = retryMockTask(taskId)
    if (!task) throw missingTaskError(taskId)
    return task
  },
}

function joinApiPath(baseUrl: string, path: string) {
  const normalizedBase = baseUrl.replace(/\/$/, '')
  return `${normalizedBase}${path}`
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    return null
  }
}

function invalidResponseError(message: string, status?: number) {
  return new ParseRepositoryError('INTERNAL_ERROR', message, { status })
}

function createApiRepository(baseUrl: string): ParseRepository {
  async function request(path: string, init?: RequestInit) {
    let response: Response

    try {
      response = await fetch(joinApiPath(baseUrl, path), init)
    } catch {
      throw new ParseRepositoryError('INTERNAL_ERROR', '暂时无法连接解析服务，请稍后重试。')
    }

    const payload = await readJson(response)
    if (!response.ok) {
      if (isApiError(payload)) {
        throw new ParseRepositoryError(payload.error.code, payload.error.message, {
          details: payload.error.details,
          status: response.status,
        })
      }

      throw invalidResponseError('解析服务返回了无法识别的错误格式。', response.status)
    }

    return payload
  }

  return {
    async createTask(input) {
      const payload = await request('/parse-tasks', createParseTaskRequest(input))
      if (!isParseTask(payload)) {
        throw invalidResponseError('创建任务接口返回了不符合共享契约的数据。')
      }
      return payload
    },

    async listTasks() {
      const payload = await request('/parse-tasks')
      if (!Array.isArray(payload) || !payload.every(isParseTask)) {
        throw invalidResponseError('任务列表接口返回了不符合共享契约的数据。')
      }
      return payload
    },

    async getTask(taskId) {
      const payload = await request(`/parse-tasks/${encodeURIComponent(taskId)}`)
      if (!isParseTask(payload)) {
        throw invalidResponseError('任务详情接口返回了不符合共享契约的数据。')
      }
      return payload
    },

    async getResult(taskId) {
      const payload = await request(`/parse-tasks/${encodeURIComponent(taskId)}/result`)
      if (!isParseResult(payload) || payload.taskId !== taskId) {
        throw invalidResponseError('任务结果接口返回了不符合共享契约的数据。')
      }
      return payload
    },
  }
}

const runtimeEnv = (import.meta as ImportMeta & {
  env?: Record<string, string | undefined>
}).env
const repositoryMode = runtimeEnv?.VITE_PARSE_API_MODE
const apiBaseUrl = runtimeEnv?.VITE_PARSE_API_BASE_URL ?? ''

export const parseRepository: ParseRepository =
  repositoryMode === 'api' || repositoryMode === 'real'
    ? createApiRepository(apiBaseUrl)
    : mockRepository

export const parseRepositoryKind =
  repositoryMode === 'api' || repositoryMode === 'real' ? 'api' : 'mock'
