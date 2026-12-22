import { describe, it, expect, vi } from 'vitest'
import { SHARE_DATA, shareSite } from './share-site.js'

const named = (name) => Object.assign(new Error(name), { name })
const clipboard = () => ({ writeText: vi.fn().mockResolvedValue() })

describe('shareSite', () => {
  it('網址固定是首頁，不帶個案代號', () => {
    expect(SHARE_DATA.url).toBe('https://diary.kidnsleep.com/')
  })

  it('有系統分享選單就用它，不動剪貼簿', async () => {
    const nav = { share: vi.fn().mockResolvedValue(), clipboard: clipboard() }
    expect(await shareSite(nav)).toBe('shared')
    expect(nav.share).toHaveBeenCalledWith(SHARE_DATA)
    expect(nav.clipboard.writeText).not.toHaveBeenCalled()
  })

  it('使用者取消時不改成複製', async () => {
    const nav = { share: vi.fn().mockRejectedValue(named('AbortError')), clipboard: clipboard() }
    expect(await shareSite(nav)).toBe('cancelled')
    expect(nav.clipboard.writeText).not.toHaveBeenCalled()
  })

  it('沒有分享選單或分享失敗時改為複製網址', async () => {
    const noShare = { clipboard: clipboard() }
    expect(await shareSite(noShare)).toBe('copied')
    expect(noShare.clipboard.writeText).toHaveBeenCalledWith(SHARE_DATA.url)

    const denied = {
      share: vi.fn().mockRejectedValue(named('NotAllowedError')),
      clipboard: clipboard(),
    }
    expect(await shareSite(denied)).toBe('copied')
  })

  it('剪貼簿也不能用時回報 failed', async () => {
    expect(await shareSite({})).toBe('failed')
  })
})
