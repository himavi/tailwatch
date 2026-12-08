// Android background check via WorkManager (expo-background-task). Android decides the exact
// timing; the minimum interval is 15 minutes.
import * as BackgroundTask from 'expo-background-task'
import * as TaskManager from 'expo-task-manager'
import { runAlertCheck } from './alerts'

export const ALERT_TASK = 'tailwatch-alert-check'

TaskManager.defineTask(ALERT_TASK, async () => {
  try {
    await runAlertCheck({ notify: true })
    return BackgroundTask.BackgroundTaskResult.Success
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed
  }
})

export async function registerBackgroundAlerts() {
  const status = await BackgroundTask.getStatusAsync()
  if (status !== BackgroundTask.BackgroundTaskStatus.Available) return false
  if (!(await TaskManager.isTaskRegisteredAsync(ALERT_TASK))) {
    await BackgroundTask.registerTaskAsync(ALERT_TASK, { minimumInterval: 15 })
  }
  return true
}
