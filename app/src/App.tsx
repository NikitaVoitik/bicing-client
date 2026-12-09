import { View } from 'nitro-ui-renderer'
import { Device, Field, Location, MapView } from 'app-bicingkit'

// Compile check of the native module; replaced by the app shell in the next commit.
export function App() {
  return (
    <View layout={{ flex: 1 }}>
      <MapView pins={[]} showsUserLocation={Location.getPermission() === 'granted'} layout={{ flex: 1 }} />
      <Field placeholder={Device.modelIdentifier()} layout={{ height: 50 }} />
    </View>
  )
}
