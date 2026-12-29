import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { LoginScreen } from '../screens/LoginScreen';
import { SubscriptionScreen } from '../screens/SubscriptionScreen';
import { CustomizationWizardScreen } from '../screens/CustomizationWizardScreen';
import { VoiceCallScreen } from '../screens/VoiceCallScreen';
import { JourneyScreen } from '../screens/JourneyScreen';
import { ChatScreen } from '../screens/ChatScreen';
import { WardrobeScreen } from '../screens/WardrobeScreen';
import { OutfitDetailScreen } from '../screens/OutfitDetailScreen';
import { RootStackParamList } from '../types/navigation';

import { SessionProvider, useSession } from '../services/session';

const Stack = createNativeStackNavigator<RootStackParamList>();

export function AppNavigator() {
  return <SessionProvider><Routes /></SessionProvider>;
}

function Routes() {
  const { account } = useSession();
  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
        {!account ? (
          <Stack.Screen name="Login" component={LoginScreen} />
        ) : !account.profile ? (
          <Stack.Screen name="CustomizationWizard" component={CustomizationWizardScreen} />
        ) : (
          <>
            <Stack.Screen name="Chat" component={ChatScreen} />
            <Stack.Screen name="Journey" component={JourneyScreen} />
            <Stack.Screen name="VoiceCall" component={VoiceCallScreen} options={{ animation: 'fade_from_bottom' }} />
            <Stack.Screen name="Wardrobe" component={WardrobeScreen} />
            <Stack.Screen name="OutfitDetail" component={OutfitDetailScreen} options={{ animation: 'fade_from_bottom' }} />
            <Stack.Screen name="EditCompanion" component={CustomizationWizardScreen} />
            <Stack.Screen name="Subscription" component={SubscriptionScreen} options={{ animation: 'slide_from_bottom' }} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
