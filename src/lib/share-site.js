// src/lib/share-site.js
// 「分享」按鈕：把眠手帳的網址傳給別人。
//
// 只送固定的首頁網址，不用 location.href —— 趨勢頁的網址帶有個案代號（babyId）。
// 紀錄都在使用者自己的裝置上，這裡不會讀取也不會送出任何紀錄。

export const SHARE_DATA = {
  title: '眠手帳',
  text: '眠手帳：免登入的兒童青少年睡眠日誌，紀錄只存在自己的裝置。',
  url: 'https://diary.kidnsleep.com/',
}

// 回傳：
//   'shared'    系統分享選單已完成
//   'cancelled' 使用者關掉分享選單
//   'copied'    沒有分享選單（多數電腦瀏覽器），已把網址複製到剪貼簿
//   'failed'    兩種都不能用，由畫面把網址顯示出來讓使用者自己複製
export const shareSite = async (nav = navigator) => {
  if (typeof nav.share === 'function') {
    try {
      await nav.share(SHARE_DATA)
      return 'shared'
    } catch (error) {
      if (error?.name === 'AbortError') return 'cancelled'
      // 其他錯誤（例如內嵌瀏覽器不允許）改用複製
    }
  }
  try {
    await nav.clipboard.writeText(SHARE_DATA.url)
    return 'copied'
  } catch {
    return 'failed'
  }
}
