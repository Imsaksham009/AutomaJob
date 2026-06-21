/**
 * LinkedIn DOM selectors, centralized with fallbacks (LinkedIn changes these
 * often and A/B tests layouts). Fix breakages here, not at call sites.
 */
export const LINKEDIN = {
  baseUrl: 'https://www.linkedin.com',
  loginUrl: 'https://www.linkedin.com/login',
  jobsSearchUrl: 'https://www.linkedin.com/jobs/search/',

  loggedInSignal: ['.global-nav__me', 'img.global-nav__me-photo', '#global-nav'],

  // Results list (left column)
  resultsList: ['.scaffold-layout__list', '.jobs-search-results-list', 'ul.jobs-search__results-list'],
  jobCard: [
    'li[data-occludable-job-id]',
    '.scaffold-layout__list-item',
    '.jobs-search-results__list-item',
    '.job-card-container',
  ],
  cardLink: ['a.job-card-container__link', 'a.job-card-list__title--link', 'a.job-card-list__title'],
  cardCompany: [
    '.artdeco-entity-lockup__subtitle',
    '.job-card-container__primary-description',
    '.job-card-container__company-name',
  ],
  cardLocation: ['.job-card-container__metadata-item', '.artdeco-entity-lockup__caption'],

  // Job detail (right pane)
  jdContainer: ['#job-details', '.jobs-description__content', '.jobs-box__html-content'],
  easyApplyButton: [
    '.jobs-apply-button',
    'button.jobs-apply-button',
    'button:has-text("Easy Apply")',
  ],
  // Present when the job applies on the company site instead of LinkedIn.
  externalApplyButton: ['button:has-text("Apply")[aria-label*="company website"]', 'a:has-text("Apply on company website")'],

  // Easy Apply modal
  modal: ['.jobs-easy-apply-modal', '.artdeco-modal'],
  modalNext: ['button[aria-label="Continue to next step"]', 'button:has-text("Next")'],
  modalReview: ['button[aria-label="Review your application"]', 'button:has-text("Review")'],
  modalSubmit: ['button[aria-label="Submit application"]', 'button:has-text("Submit application")'],
  modalDismiss: ['button[aria-label="Dismiss"]', '.artdeco-modal__dismiss'],
  modalDiscard: ['button[data-control-name="discard_application_confirm_btn"]', 'button:has-text("Discard")'],
  // Question fields inside the modal
  modalTextInput: ['.jobs-easy-apply-modal input[type="text"]', '.artdeco-modal input.artdeco-text-input--input'],
  modalLabel: ['.jobs-easy-apply-form-element label', '.fb-dash-form-element label'],

  // Hiring team / recruiter on the job page
  hiringTeam: ['.hirer-card__hirer-information', '.jobs-poster__name'],

  // People search
  peopleSearchUrl: 'https://www.linkedin.com/search/results/people/',
  personCard: ['.reusable-search__result-container', '.entity-result', 'li.reusable-search__result-container'],
  personNameLink: ['.entity-result__title-text a.app-aware-link', '.entity-result__title-text a', 'a.app-aware-link span[aria-hidden="true"]'],
  personHeadline: ['.entity-result__primary-subtitle', '.entity-result__summary'],

  // Connection request + note flow
  connectButton: ['button[aria-label*="Invite"][aria-label*="connect"]', 'button:has-text("Connect")'],
  moreButton: ['button[aria-label="More actions"]', 'button:has-text("More")'],
  addNoteButton: ['button[aria-label="Add a note"]', 'button:has-text("Add a note")'],
  noteTextarea: ['#custom-message', 'textarea[name="message"]'],
  sendInviteButton: ['button[aria-label="Send now"]', 'button[aria-label="Send invitation"]', 'button:has-text("Send")'],

  // Direct message flow (1st-degree / follow-ups)
  messageButton: ['button[aria-label*="Message"]', 'a[aria-label*="Message"]'],
  messageBox: ['.msg-form__contenteditable', 'div[contenteditable="true"][role="textbox"]'],
  messageSendButton: ['button.msg-form__send-button', 'button:has-text("Send")'],
} as const;
