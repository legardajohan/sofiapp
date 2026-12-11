import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import TabsLayout from '../../app/(app)/(tabs)/_layout';

// MOB-10 criterion 1: the four tabs, in order, each with its label and icon. The bottom-tab navigator
// itself needs native animation drivers, so a stand-in renders what the layout configures.
interface ScreenProps {
  name: string;
  options: { title: string; tabBarIcon(props: { color: string; size: number; focused: boolean }): ReactNode };
}

jest.mock('expo-router', () => {
  const { Text: MockText } = jest.requireActual<typeof import('react-native')>('react-native');
  const Tabs = ({ children }: { children: ReactNode }): ReactNode => children;
  Tabs.Screen = function TabsScreen({ name, options }: ScreenProps): ReactNode {
    return (
      <>
        <MockText testID={`tab-${name}`}>{options.title}</MockText>
        {options.tabBarIcon({ color: '#000000', size: 24, focused: false })}
      </>
    );
  };
  return { Tabs };
});
jest.mock('@/theme/use-theme-colors', () => ({
  useThemeColors: () => ({ primary: '#2563eb', mutedForeground: '#6b7280', card: '#ffffff', border: '#e5e7eb' }),
}));

describe('tabs layout', () => {
  it('shows Bandeja, Leads, Organizador and Más, in that order', async () => {
    await render(<TabsLayout />);
    expect(screen.getAllByTestId(/^tab-/).map((t) => t.props.children)).toEqual([
      'Bandeja',
      'Leads',
      'Organizador',
      'Más',
    ]);
    expect(screen.getByTestId('tab-index')).toHaveTextContent('Bandeja');
  });
});
