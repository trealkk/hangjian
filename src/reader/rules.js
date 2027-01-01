const marker = '[data-hangjian-zh]',
  own = marker + ',[data-hangjian-toast],[data-hangjian-selection]';
const protectedNodes = [
  own,
  '[data-hj-video]',
  '[data-testid="videoPlayer"]',
  '[data-testid="videoComponent"]',
  '.html5-video-player',
  '.ytp-caption-window-container',
  'ytd-transcript-segment-renderer',
  'transcript-segment-view-model',
  '[role=textbox]',
  '[role=searchbox]',
  '[hidden]',
  '[inert]',
  'output',
  'datalist',
  'textarea',
  'input',
  'select',
  'option',
  'pre',
  'code',
  'samp',
  'kbd',
  'script',
  'style',
  'noscript',
  'template',
  'svg',
  'canvas',
  'video',
  'iframe',
  'math',
  '.katex',
  'mjx-container',
  '[role=math]',
  '.MathJax',
  '[contenteditable]:not([contenteditable=false])',
  '[translate=no]',
  '.notranslate',
  '.sr-only',
  '.visually-hidden',
  'immersive-translate-target-wrapper',
  '[data-tab-translation-translation-mode]',
].join(',');
// Form text is never article content. Only allowlisted static copy is handled
// by the browser-only interface translator (including during a Codex session).
const formScope = 'form,fieldset,[role=form]';
const fieldNames = 'label,legend';
const fieldScope = [formScope, fieldNames].join(',');
const excluded = [protectedNodes, fieldScope, '[aria-hidden=true]'].join(',');
const heading = 'h1,h2,h3,h4,h5,h6,[role=heading]';
const bars =
  'nav,[role=navigation],[role=banner],[role=menubar],[role=toolbar],[role=tablist],header:not(main header,article header,section header,[role=main] header)';
const panels =
  'footer,aside,dialog,menu,[popover],[role=dialog],[role=menu],[role=listbox],[role=tree],[role=complementary],[role=contentinfo]';
const widgets =
  '.breadcrumb,.breadcrumbs,.pagination,.sidebar,.dropdown-menu,.navbar,.nav-menu,.toolbar,.tab-list,.nav-tabs,[aria-label*="breadcrumb" i],[aria-label*="pagination" i]';
const regions = [bars, panels, widgets].join(',');
const controls =
  'summary,[role=tab],[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio],[role=treeitem],[role=option],[aria-haspopup]:not([aria-haspopup=false]),button[aria-expanded],[role=button][aria-expanded]';
const primaryTargets = [
  controls,
  'a,button,[role=button],[role=link]',
  heading,
  '[role=group] > [id]',
].join(',');
const cardTitle =
  '[data-component="headline" i],[data-slot=title],.card-title,.card__title,[itemprop=headline]';
const cardCategory =
  '.card-category,.card__category,[data-slot=category],[data-component="caption" i] > [class*="metapart" i]';
const helperText =
  '.form-text,.form-description,.help-block,[role=note],p.note,.form-group p,.form-checkbox p';
const fieldBadge = '.form-checkbox > .Label';
const formTargets = [fieldNames, helperText, fieldBadge, ':is(' + formScope + ') p'].join(',');
const settingTitle = 'strong:has(+ p)';
const targets = [primaryTargets, cardCategory, formTargets, settingTitle].join(',');
// Navigation and transient UI are never part of the article snapshot, even within <main>.
const skip = [excluded, regions, controls].join(',');
const strong = heading + ',p,figcaption,dt,dd,blockquote,li,td,th,summary,[data-testid=tweetText]';
const candidates = strong + ',a,button,div,span,section,article,small,main';
const nested =
  'p,h1,h2,h3,h4,h5,h6,ul,ol,dl,table,blockquote,figcaption,figure,article,section,main,div,pre,details,summary,[role=heading],[data-testid=tweetText]';
const fonts = '"PingFang SC","Microsoft YaHei","Source Han Sans SC","Noto Sans SC",system-ui,sans-serif';
const labels = new Map(
  Object.entries({
    explore: '探索',
    catalog: '目录',
    'learn more': '了解更多',
    'read more': '阅读更多',
    'model details': '模型详情',
    'read announcement': '阅读公告',
    view: '查看',
    'system card': '系统卡',
    'sign up': '注册',
    'log in': '登录',
    'get started': '开始使用',
    home: '首页',
    news: '新闻',
    research: '研究',
    policy: '政策',
    commitments: '承诺',
    company: '公司',
    overview: '概览',
    search: '搜索',
    'open search': '打开搜索',
    menu: '菜单',
    'open menu': '打开菜单',
    'close menu': '关闭菜单',
    'toggle menu': '切换菜单',
    'open navigation menu': '打开导航菜单',
    about: '关于',
    'about us': '关于我们',
    'who we are': '公司简介',
    'join us': '加入我们',
    'our mission': '我们的使命',
    products: '产品',
    models: '模型',
    solutions: '解决方案',
    customers: '客户',
    careers: '招聘',
    events: '活动',
    leadership: '管理团队',
    programs: '项目',
    announcements: '公告',
    'help and security': '帮助与安全',
    'terms and policies': '条款与政策',
    support: '支持',
    contact: '联系',
    'contact us': '联系我们',
    'contact sales': '联系销售',
    help: '帮助',
    docs: '文档',
    documentation: '文档',
    pricing: '价格',
    resources: '资源',
    developers: '开发者',
    blog: '博客',
    guides: '指南',
    features: '功能',
    examples: '示例',
    community: '社区',
    security: '安全',
    'small business': '小型企业',
    'small businesses': '小型企业',
    enterprise: '企业',
    'ai agents': 'AI 智能体',
    'customer support': '客户支持',
    coding: '编程',
    'code modernization': '代码现代化',
    legal: '法律',
    privacy: '隐私',
    'privacy policy': '隐私政策',
    terms: '条款',
    'terms of use': '使用条款',
    'terms of service': '服务条款',
    settings: '设置',
    account: '账户',
    profile: '个人资料',
    notifications: '通知',
    'sign in': '登录',
    'sign out': '退出登录',
    'log out': '退出登录',
    more: '更多',
    'more options': '更多选项',
    close: '关闭',
    open: '打开',
    next: '下一页',
    previous: '上一页',
    'next page': '下一页',
    'previous page': '上一页',
    back: '返回',
    'back to top': '返回顶部',
    expand: '展开',
    collapse: '收起',
    'show more': '显示更多',
    'show less': '收起',
    'view all': '查看全部',
    all: '全部',
    latest: '最新',
    popular: '热门',
    filter: '筛选',
    filters: '筛选',
    sort: '排序',
    'sort by': '排序方式',
    download: '下载',
    'download app': '下载应用',
    share: '分享',
    copy: '复制',
    edit: '编辑',
    cancel: '取消',
    save: '保存',
    rename: '重命名',
    delete: '删除',
    details: '详情',
    contents: '目录',
    'table of contents': '目录',
    faq: '常见问题',
    language: '语言',
    'help center': '帮助中心',
    dashboard: '概览',
    ホーム: '首页',
    ニュース: '新闻',
    メニュー: '菜单',
    検索: '搜索',
    ログイン: '登录',
    次へ: '下一页',
    前へ: '上一页',
  }),
);
const isGitHub = location.hostname === 'github.com';
if (isGitHub)
  for (const [k, v] of Object.entries({
    general: '常规',
    access: '访问权限',
    moderation: '内容管理',
    issues: '议题',
    'pull requests': '拉取请求',
    actions: '自动化',
    insights: '统计分析',
    copilot: 'Copilot',
    'repository name': '仓库名称',
    'template repository': '模板仓库',
    'default message': '默认提交信息',
    preview: '预览',
    'default branch': '默认分支',
    releases: '发布版本',
    'enable release immutability': '禁止修改已发布的版本',
    'social preview': '社交分享预览',
    'danger zone': '高风险操作',
    'change repository visibility': '更改仓库可见性',
    'change visibility': '更改可见性',
    'transfer ownership': '转移所有权',
    'archive this repository': '归档此仓库',
    'delete this repository': '删除此仓库',
    wikis: '维基文档',
  }))
    labels.set(k, v);
const isAnthropic = /^(?:www\.)?anthropic\.com$/i.test(location.hostname);
if (isAnthropic)
  for (const [k, v] of Object.entries({
    'try claude': '体验 Claude',
    'claude console': 'Claude 控制台',
    console: '控制台',
    alignment: '对齐',
    interpretability: '可解释性',
    engineering: '工程',
    science: '科学',
    institute: '研究院',
    'the anthropic institute': 'Anthropic 研究院',
    economics: '经济学',
    'frontier red team': '前沿红队',
    'societal impacts': '社会影响',
    transparency: '透明度',
    'threat intelligence': '威胁情报',
    'responsible scaling policy': '负责任的扩展政策',
    'frontier safety roadmap': '前沿安全路线图',
    'beneficial deployments': '有益应用',
    'claude’s constitution': 'Claude 宪法',
    'policy on the ai exponential': 'AI 指数级发展政策',
    'inside anthropic': '走进 Anthropic',
    'public benefit report': '公益报告',
    'economic futures': '经济的未来',
    'anthropic home': 'Anthropic 首页',
    'pause artwork motion': '暂停动画',
    'resume artwork motion': '继续播放动画',
  }))
    labels.set(k, v);
const product =
  /^(?:Claude(?: (?:Code|AI|Corps|Cowork|Conjectures))?|(?:Claude )?(?:Fable|Mythos|Sonnet|Opus|Haiku))(?: \d+(?:\.\d+)*)?$/i;
function releaseTitle(text) {
  if (!isAnthropic) return;
  const hero = text.replace(/^[\uE000-\uF8FF]\s*/, '');
  if (
    /^Claude /i.test(hero) &&
    hero.includes(' and ') &&
    hero.split(' and ').every((name) => product.test(name))
  )
    return hero.replace(' and ', ' 和 ');
  if (!/^Introducing /i.test(text)) return;
  const names = text.slice(12).split(/ (?:and|&) /i);
  if (names.every((name) => product.test(name))) return '推出 ' + names.join(' 和 ');
}
function keepBrand(text, zh) {
  if (!isAnthropic || !/\bClaude\b/i.test(text)) return zh;
  if (/\bClaude Sonnet\b/i.test(text)) zh = zh.replace(/克劳德[ ·]*十四行诗/g, 'Claude Sonnet');
  return zh.replace(/克劳德/g, 'Claude');
}
function source(t) {
  if (
    t.length < 2 ||
    t.length > 15000 ||
    /^(?:https?:|www\.|\S+@\S+\.|[\d\s.,:/%+-]+$)/i.test(t) ||
    /\b(?:sk-[A-Za-z0-9_-]{18,}|[A-Za-z0-9_-]{70,})\b/.test(t)
  )
    return '';
  if ((t.match(/[\u3041-\u3096\u30a1-\u30fa]/g)?.length || 0) >= 2) return 'ja';
  if (isAnthropic && (product.test(t) || /^(?:Anthropic|Claude\.ai|Conjectures)$/i.test(t))) return '';
  if (!/[A-Za-z]{2}/.test(t)) return '';
  const a = t.match(/[a-z]/gi)?.length || 0,
    b = t.match(/[\u3400-\u9fff\uac00-\ud7af]/g)?.length || 0;
  return a > 4 * b ? 'en' : '';
}
const norm = (t) => t.replace(/\s+/g, ' ').trim();

export {
  marker,
  own,
  protectedNodes,
  fieldScope,
  fieldBadge,
  settingTitle,
  fieldNames,
  helperText,
  isGitHub,
  heading,
  bars,
  panels,
  regions,
  controls,
  primaryTargets,
  cardTitle,
  cardCategory,
  targets,
  skip,
  strong,
  candidates,
  nested,
  fonts,
  labels,
  isAnthropic,
  releaseTitle,
  keepBrand,
  source,
  norm,
};
