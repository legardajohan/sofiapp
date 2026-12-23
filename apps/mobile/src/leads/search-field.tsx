import { Search, X } from 'lucide-react-native';
import { useEffect, useState, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { Input } from '@/components/ui/input';
import { useThemeColors } from '@/theme/use-theme-colors';

/** Wait after the last key before searching: one request per word, not per letter. */
export const SEARCH_DELAY_MS = 300;

/**
 * Free-text search (MOB-14 D3, D7). The text lives here while typing and reaches the list after a
 * pause; an outside change (the filters' «Limpiar») is followed.
 */
export function SearchField({
  value,
  onSearch,
  placeholder,
  testID,
}: {
  value: string | undefined;
  onSearch(q: string | undefined): void;
  placeholder: string;
  testID?: string;
}): ReactElement {
  const colors = useThemeColors();
  const [text, setText] = useState(value ?? '');
  // An outside change (the filters' «Limpiar») wins over what was typed: adjusted while rendering,
  // not in an effect, so there is no extra render with the stale text.
  const [synced, setSynced] = useState(value);
  if (value !== synced) {
    setSynced(value);
    setText(value ?? '');
  }

  useEffect(() => {
    const clean = text.trim();
    if (clean === (value ?? '')) return;
    const id = setTimeout(() => onSearch(clean === '' ? undefined : clean), SEARCH_DELAY_MS);
    return () => clearTimeout(id);
  }, [text, value, onSearch]);

  return (
    <View className="flex-1 justify-center">
      <View className="absolute left-3 z-10" pointerEvents="none">
        <Search size={18} color={colors.mutedForeground} />
      </View>
      <Input
        testID={testID}
        accessibilityLabel={placeholder}
        value={text}
        onChangeText={setText}
        placeholder={placeholder}
        returnKeyType="search"
        autoCorrect={false}
        maxLength={80}
        className="pl-10 pr-11"
      />
      {text !== '' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Borrar búsqueda"
          onPress={() => {
            setText('');
            onSearch(undefined);
          }}
          className="absolute right-0 h-12 w-11 items-center justify-center"
        >
          <X size={18} color={colors.mutedForeground} />
        </Pressable>
      ) : null}
    </View>
  );
}
