// `nitro-ui-core`: the app reads `Platform` only. `?platform=android` switches the app's Android branches on.
import { device } from './env'

export const Platform = {
  OS: device.platform,
  select<IOS, Android>(values: { ios: IOS; android: Android }): IOS | Android {
    return values[device.platform]
  },
}

export const Linking = {
  openURL(url: string): Promise<void> {
    console.info('[web-preview] Linking.openURL', url)
    return Promise.resolve()
  },
}
