/**
 * Naukri DOM selectors, centralized so they're easy to fix when the site changes.
 * Each entry lists fallbacks tried in order — Naukri ships multiple layouts.
 */
export const NAUKRI = {
  baseUrl: 'https://www.naukri.com',
  loginUrl: 'https://www.naukri.com/nlogin/login',

  // A reliable "you are logged in" signal (profile widget in the navbar).
  loggedInSignal: ['.nI-gNb-drawer__icon', '.view-profile-wrapper', '[title="My Naukri"]'],

  // Search results
  jobCard: ['.srp-jobtuple-wrapper', 'article.jobTuple', '.jobTuple'],
  cardTitle: ['a.title', 'a.jobTupleHeader', '.title a'],
  cardCompany: ['a.comp-name', 'a.subTitle', '.companyInfo a'],
  cardLocation: ['.locWdth', '.loc span', '.location'],
  cardExperience: ['.expwdth', '.exp span', '.experience'],
  cardDescription: ['.job-description', '.job-desc'],

  // Job detail page
  jdContainer: ['.styles_JDC__dang-inner-html__h0K4t', '.job-desc', '.dang-inner-html', '.jd-desc'],
  applyButton: ['#apply-button', '.apply-button', 'button.styles_apply-button__uJI3A'],
  // External redirect / "Apply on company site" variant.
  companySiteApply: ['#company-site-button', '.company-site-button', 'a:has-text("Apply on company site")'],

  // Chatbot that asks application questions
  chatbotDrawer: ['.chatbot_DrawerContentWrapper', '.chatbot_Drawer', '._chatBot'],
  chatbotQuestion: ['.botMsg', '.chatbot_MessageContainer .botItem', '.msg'],
  chatbotTextInput: ['.textArea', 'div[contenteditable="true"]', 'textarea'],
  chatbotSend: ['.sendMsg', '.send', 'div.sendMsgbtn'],
  // Single-select / radio chip options sometimes presented instead of free text.
  chatbotChips: ['.ssc__heading + div .chatbot_Chip', '.singleselect-radiobutton-container label', '.chatbot_Chip'],

  applySuccessToast: ['.apply-message', ':has-text("successfully applied")', ':has-text("You have successfully applied")'],
} as const;
