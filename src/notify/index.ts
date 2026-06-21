/**
 * Notification + approval channel (currently Discord).
 *
 * Everything outside this folder imports from here, so swapping the provider
 * (Slack, email, etc.) only means adding a sibling transport and re-exporting it.
 */
export {
  startNotifier,
  onApproval,
  sendNotification,
  sendApprovalCard,
  type ApprovalHandler,
} from './discord';

export * from './notify';
