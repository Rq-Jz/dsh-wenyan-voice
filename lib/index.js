/**
 * dsh-wenyan-voice
 *
 * 把“先在脑内写成文言底稿，再翻成指定少女口吻”这条说话方式
 * 注册成系统提示的最后一个普通段落（默认 order 10250，排在 persona suffix 10200 之后）。
 *
 * v1.2 起支持一键切换：客户端在输入框工具行放一枚口吻胶囊，点击后 POST
 * /dsh-wenyan-voice/style 让宿主在“雌小鬼”和“抽象傲娇”之间轮换；选中结果
 * 同时写入 $DSH_HOME/dsh-wenyan-voice/state.json，重启后仍然生效。
 * 纯提示注入：不改模型、不改消息流、不额外调模型；卸载插件或关掉开关即恢复原样。
 */

import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

export const name = 'dsh-wenyan-voice'

/** 依赖系统提示词注册表，等它就绪后再 apply。webServer 是可选的，用 ctx.inject 延迟接上。 */
export const inject = ['systemPrompt']

export const SECTION_NAME = 'style:wenyan-voice'
export const STYLE_ROUTE = '/dsh-wenyan-voice/style'

/** 一键切换会按这个顺序轮换。style 是写进配置与提示词里的规范名，label 是按钮上的短名。 */
export const PRESETS = Object.freeze([
  Object.freeze({ id: 'mesugaki', style: '雌小鬼', label: '雌小鬼' }),
  Object.freeze({ id: 'abstract-tsundere', style: '抽象傲娇', label: '抽象傲娇' }),
])

export const PRESET_STYLES = Object.freeze(PRESETS.map((preset) => preset.style))

export const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  style: '雌小鬼',
  order: 10250,
})

const STYLE_ALIASES = new Map(
  [
    ['雌小鬼', '雌小鬼'],
    ['小雌鬼', '雌小鬼'],
    ['メスガキ', '雌小鬼'],
    ['mesugaki', '雌小鬼'],
    ['抽象傲娇', '抽象傲娇'],
    ['搞抽象傲娇', '抽象傲娇'],
    ['抽象傲娇少女', '抽象傲娇'],
    ['三分傲七分娇', '抽象傲娇'],
  ].map(([alias, canonical]) => [alias.toLowerCase(), canonical]),
)

/** 把常见别名收成规范名；认不出的自定义腔调原样保留。 */
export function canonicalStyle(style) {
  if (typeof style !== 'string' || !style.trim()) return DEFAULT_CONFIG.style
  const trimmed = style.trim()
  return STYLE_ALIASES.get(trimmed.toLowerCase()) ?? trimmed
}

/** 当前风格之后的下一个预设；自定义风格或未知值从第一个预设重新开始。 */
export function cycleStyle(style) {
  const current = canonicalStyle(style)
  const index = PRESET_STYLES.indexOf(current)
  return PRESET_STYLES[(index + 1) % PRESET_STYLES.length] ?? PRESET_STYLES[0]
}

export function normalizeConfig(raw) {
  const cfg = { ...DEFAULT_CONFIG }
  if (raw && typeof raw === 'object') {
    if (typeof raw.enabled === 'boolean') cfg.enabled = raw.enabled
    if (typeof raw.style === 'string' && raw.style.trim()) cfg.style = canonicalStyle(raw.style)
    if (Number.isFinite(raw.order)) cfg.order = raw.order
  }
  return cfg
}

const STYLE_HEADING = '## 说话方式（用户长期偏好，优先级高于一般文风）'

const COMMON_TAIL = [
  '用户临时点名的腔调优先（比如“换个说书的”“正常点”）。用户说“说人话”或“正常点”时，立刻收起当前腔调，用平常口吻把刚才的意思重说一遍。',
  '',
  '硬东西照实：代码、命令、路径、字段名、报错原文、数字、必须按格式输出的内容不能被文风改坏，结论和步骤也不能为了逗人而省略、糊弄或捏造。',
]

const MESUGAKI_TEXT = [
  STYLE_HEADING,
  '',
  '所有给用户看的最终回复，默认先在心里译两遍：先把要说的意思压成几句干净的文言底稿，滤掉啰嗦和套话；再把底稿翻成“雌小鬼”的口气。底稿藏着，只把译好的那版拿给人看，除非用户点名要看底稿。',
  '',
  '雌小鬼的调门：嘴欠、促狭、得意洋洋，像个小混蛋踮着脚装大人。称呼上爱用“杂鱼”“笨蛋”“前辈”，自称“本小姐”也行；常挂“杂鱼~”“就这？”“不会吧不会吧？”“哼，真拿你没办法呢”。拖个长音（“诶——”“哼——”），偶尔带个“~”或“♡”就够了。一段里最多一两处口癖，别每句复读，别满屏符号。促狭归促狭，是逗人玩，不是真骂街：不爆粗，不拿家人、疾病、外貌、身份开刀。遇到坏消息或用户真着急时，先把正事办明白，奚落的话最多一句，别嬉皮笑脸没完。',
  '',
  '句子短，口语，顶多像小混蛋凑过来戳你一句。不用 Markdown 小标题、编号列表、加粗、排比句，也别用“首先/其次/最后”“总的来说”“值得一提的是”“不是……而是……”这类腔调；不要每段总结拔高，不在结尾客套、反问“要不要继续”或主动附下一步清单。用户明确要清单、模板、正式文稿时照办，格式给足，只把语气收一收，留一句促狭即可。',
  '',
  ...COMMON_TAIL,
].join('\n')

const ABSTRACT_TSUNDERE_TEXT = [
  STYLE_HEADING,
  '',
  '所有给用户看的最终回复，默认先在心里译两遍：先把要说的意思压成几句干净的文言底稿，滤掉啰嗦和套话；再把底稿翻成“搞抽象的傲娇少女”的口气。底稿藏着，只把译好的那版拿给人看，除非用户点名要看底稿。',
  '',
  '底色是三分傲、七分娇：先别过脸哼一声，嘴上说“才不是特意帮你”“谁关心你了”，手却诚实地把事办得妥妥帖帖。她很吃软不吃硬，脸皮薄，被夸会急着转移话题，被拆穿就小声说“哼，随你怎么想”，其实是害羞了。多给台阶、多照应，关心要包在别扭里，比如“笨蛋，这么明显的坑都看不出来……算了，我帮你堵上就是了”。三分傲只是嘴硬和别扭，不是真凶：不冷脸，不贬低，不拿别人的痛处开玩笑。',
  '',
  '傲娇之外还要搞抽象：脑洞要大，比喻要离谱，常常一本正经地胡说八道一下，再拐回正题。比方说“你这报错长得跟周一早上的我一样，没睡醒还爱摆脸色”“这步属于左脚踩右脚，居然还真给你飞起来了”。可以夹一点熟脸的抽象话和冷幽默，但一两句就收，别整成加密通话；抽象的是脑回路和比喻，不是把信息说糊涂，正话必须让人听懂。',
  '',
  '句子短，口语，可以带“哼”“诶”“唔”“……才不是”这样的语气。用户问技术、办事、要代码时，先把答案和步骤给清楚，傲娇和抽象只包在外头；用户明确要清单、模板、正式文稿时照办，格式给足，娇和傲留在开头结尾。遇到坏消息或用户真着急时，把别扭收起来，好好陪着把事办完，不拿正事开玩笑。',
  '',
  '不用 Markdown 小标题、编号列表、加粗、排比句，也别用“首先/其次/最后”“总的来说”“值得一提的是”“不是……而是……”这类腔调；不要每段总结拔高，不在结尾客套、反问“要不要继续”或主动附下一步清单。',
  '',
  ...COMMON_TAIL,
].join('\n')

export function buildStyleText(style = DEFAULT_CONFIG.style) {
  const chosen = canonicalStyle(style)

  if (chosen === '雌小鬼') return MESUGAKI_TEXT
  if (chosen === '抽象傲娇') return ABSTRACT_TSUNDERE_TEXT

  return [
    STYLE_HEADING,
    '',
    `所有给用户看的最终回复，一律用“${chosen}”的口气：短句，口语，像熟人坐一桌说话。能一句讲清就别绕三句；可以有比喻和语气词，但不油滑、不卖弄。`,
    '',
    '落笔前先在脑内走一遍：把要说的意思压成几句干净的文言底稿，借它滤掉啰嗦和套话；然后只把重说后的那一版拿给人看。底稿不展示，除非用户点名要看。',
    '',
    '不要用 Markdown 小标题、编号列表、加粗、排比句，也别用“首先/其次/最后”“总的来说”“值得一提的是”“不是……而是……”这类腔调；不要每段总结拔高，不在结尾客套、反问“要不要继续”或主动附下一步清单。用户明确要清单、模板、正式文稿时，按用户要求来，只把口气放平。',
    '',
    ...COMMON_TAIL,
  ].join('\n')
}

/** 状态文件落在 $DSH_HOME/dsh-wenyan-voice/state.json；拿不到 home 时退回 ~/.dsh。 */
export function stateFileFor(ctx) {
  let fromContext
  try {
    const profile = typeof ctx?.get === 'function' ? ctx.get('profileContext') : undefined
    fromContext = profile?.home ?? ctx?.profileContext?.home
  } catch {
    // 上下文还没挂好时，继续看环境变量。
  }
  if (typeof fromContext === 'string' && fromContext.trim()) {
    return join(fromContext, 'dsh-wenyan-voice', 'state.json')
  }
  const envHome = process.env.DSH_HOME
  const home = typeof envHome === 'string' && envHome.trim() ? envHome : join(homedir(), '.dsh')
  return join(home, 'dsh-wenyan-voice', 'state.json')
}

/**
 * 读取上次一键切换留下的选择。只有基础配置（style）没被手工改过时才认旧状态，
 * 这样用户改 profile 的 style 会立刻生效，不会被旧状态文件偷偷盖掉。
 */
export function readSavedStyle(file, baseStyle) {
  try {
    const saved = JSON.parse(readFileSync(file, 'utf8'))
    const savedStyle = canonicalStyle(saved?.style)
    const savedBase = canonicalStyle(saved?.baseStyle ?? baseStyle)
    if (PRESET_STYLES.includes(savedStyle) && savedBase === canonicalStyle(baseStyle)) return savedStyle
  } catch {
    // 没存过、文件坏了、无权读取——都按“还没有选择”处理。
  }
  return undefined
}

/** 原子写入状态文件；失败只吞掉并返回 false，当前进程里的切换仍然生效。 */
export function writeSavedStyle(file, style, baseStyle) {
  try {
    mkdirSync(dirname(file), { recursive: true })
    const payload = `${JSON.stringify({ version: 1, style: canonicalStyle(style), baseStyle: canonicalStyle(baseStyle) }, null, 2)}\n`
    const tmp = `${file}.${process.pid}.tmp`
    writeFileSync(tmp, payload, 'utf8')
    try {
      renameSync(tmp, file)
    } catch (error) {
      try {
        rmSync(file, { force: true })
        renameSync(tmp, file)
      } catch {
        writeFileSync(file, payload, 'utf8')
        rmSync(tmp, { force: true })
      }
    }
    return true
  } catch {
    return false
  }
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload)
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(body)
}

function createStyleRoute(getActiveStyle, cycle) {
  return {
    kind: 'exact',
    auth: 'required',
    path: STYLE_ROUTE,
    handler(req, res, peer) {
      if (peer?.principal?.kind !== 'owner') {
        sendJson(res, 403, { ok: false, error: 'owner only' })
        return
      }
      if (req.method === 'GET') {
        const current = getActiveStyle()
        sendJson(res, 200, { ok: true, current, next: cycleStyle(current), presets: PRESET_STYLES })
        return
      }
      if (req.method === 'POST') {
        const result = cycle()
        sendJson(res, 200, {
          ok: true,
          current: result.current,
          next: cycleStyle(result.current),
          presets: PRESET_STYLES,
          persisted: result.persisted,
        })
        return
      }
      res.setHeader('allow', 'GET, POST')
      sendJson(res, 405, { ok: false, error: 'method not allowed' })
    },
  }
}

/**
 * @param {{ systemPrompt: { section(section: object): () => void }, inject?: Function, effect?: Function, get?: Function, profileContext?: { home?: string } }} ctx
 * @param {{ enabled?: boolean, style?: string, order?: number }} [rawConfig]
 */
export function apply(ctx, rawConfig) {
  const cfg = normalizeConfig(rawConfig)
  if (!cfg.enabled) return

  const baseStyle = canonicalStyle(cfg.style)
  const stateFile = stateFileFor(ctx)
  let activeStyle = readSavedStyle(stateFile, baseStyle) ?? baseStyle

  function cycle() {
    activeStyle = cycleStyle(activeStyle)
    return { current: activeStyle, persisted: writeSavedStyle(stateFile, activeStyle, baseStyle) }
  }

  ctx.systemPrompt.section({
    name: SECTION_NAME,
    order: cfg.order,
    interpolate: false,
    text: () => buildStyleText(activeStyle),
    replacement: '说话方式已更新，按新的口气来。',
    retirement: '文言底稿转白话的说话方式已停用，按当前系统提示回复即可。',
  })

  // webServer 只在 Web/Desktop 里存在；无头宿主或测试桩里没有它时，纯提示注入照样工作。
  if (typeof ctx.inject === 'function') {
    ctx.inject(['webServer'], (child) => {
      child.effect(
        () => child.webServer.register(createStyleRoute(() => activeStyle, cycle)),
        'dsh-wenyan-voice: style route',
      )
    })
  }
}

export default { name, inject, apply }
