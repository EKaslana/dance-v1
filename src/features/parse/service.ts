import { parseRepository, ParseRepositoryError } from './repository'
import type { CreateParseTaskInput, ParseResult, ParseTask } from './types'

export const parseService = {
  createTask(input: CreateParseTaskInput) {
    return parseRepository.createTask(input)
  },

  listTasks() {
    return parseRepository.listTasks()
  },

  getTask(taskId: string) {
    return parseRepository.getTask(taskId)
  },

  getResult(taskId: string) {
    return parseRepository.getResult(taskId)
  },

  getHandPose(taskId: string) {
    return parseRepository.getHandPose(taskId)
  },

  getSkeleton3d(taskId: string) {
    return parseRepository.getSkeleton3d(taskId)
  },

  getVideoUrl(taskId: string) {
    return parseRepository.getVideoUrl(taskId)
  },

  resolveMediaUrl(mediaUrl: string) {
    return parseRepository.resolveMediaUrl(mediaUrl)
  },

  async listAvailableResults(tasks: ParseTask[]): Promise<ParseResult[]> {
    const completedTasks = tasks.filter((task) => task.resultAvailable)
    const responses = await Promise.allSettled(
      completedTasks.map((task) => parseRepository.getResult(task.id)),
    )

    return responses.flatMap((response) =>
      response.status === 'fulfilled' ? [response.value] : [],
    )
  },

  retryTask(task: ParseTask) {
    if (!task.source.inputUrl) {
      throw new ParseRepositoryError(
        'INVALID_INPUT',
        '文件任务无法自动重试，请重新选择原视频文件后创建新任务。',
        { details: { taskId: task.id } },
      )
    }

    if (parseRepository.retryTask) {
      return parseRepository.retryTask(task.id)
    }

    return parseRepository.createTask({
      inputUrl: task.source.inputUrl,
      title: task.source.title,
    })
  },
}

export function getParseErrorMessage(error: unknown) {
  if (error instanceof ParseRepositoryError) return error.message
  return '解析服务暂时不可用，请稍后重试。'
}
