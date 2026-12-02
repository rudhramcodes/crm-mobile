import * as Haptics from 'expo-haptics';
import { Host, Picker, Text } from '@expo/ui/swift-ui';
import { controlSize, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';

// iOS: the native segmented control. Android and web keep the custom pill in Tabs.jsx.
export function Tabs({ tabs, value, onChange }) {
  return (
    <Host matchContents={{ vertical: true }}>
      <Picker
        modifiers={[pickerStyle('segmented'), controlSize('large')]}
        selection={value}
        onSelectionChange={(v) => { if (v === value) return; Haptics.selectionAsync(); onChange(v); }}
      >
        {tabs.map((t) => (
          <Text key={t.value} modifiers={[tag(t.value)]}>{t.count ? `${t.label} ${t.count > 99 ? '99+' : t.count}` : t.label}</Text>
        ))}
      </Picker>
    </Host>
  );
}
