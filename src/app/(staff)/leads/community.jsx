import { useState } from 'react';
import { Linking, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { Copy } from 'lucide-react-native';
import { Button, Card, Pressable, Screen, SheetHeader, Text, Toggle, backTo, leadStatus, showToast } from '@/components';
import { BRAND_COMMUNITY_NAMES } from '@/constants';
import { useUpdateLeadMutation } from '@/services/leadApi';
import { useTheme } from '@/constants/theme';
import { runAction } from '@/utils/actions';
import { telLink, waLink } from '@/utils/leads';

// SOP before a new lead moves on (or is called): create its WhatsApp community group, named by venture + client ID.
// Params: id, name, brand, clientId, phone, and either status (stage to set) or then (call | whatsapp).
export default function CommunityGroup() {
  const theme = useTheme();
  const p = useLocalSearchParams();
  const [update, { isLoading }] = useUpdateLeadMutation();
  const [done, setDone] = useState(false);
  const brand = p.brand || 'panigrahna';
  // Never make one up: a guessed ID would belong to another client, and the group would carry it.
  const clientId = p.clientId || '';

  const copy = async () => {
    await Clipboard.setStringAsync(clientId);
    showToast({ title: 'Client ID copied', tone: 'success' });
  };
  const confirm = async () => {
    if (p.then) {
      // Only new leads come here to be contacted. With the group made, it moves to Contacted, so the next
      // call doesn't ask again. The call still goes ahead if that update fails.
      await runAction(update({ id: p.id, status: 'contacted' }), 'Moved to Contacted', "Couldn't mark it contacted");
      backTo(`/leads/${p.id}`);
      return Linking.openURL(p.then === 'call' ? telLink(p.phone) : waLink(p.phone)).catch(() => showToast({ title: "Couldn't open it" }));
    }
    const s = leadStatus(p.status);
    if (await runAction(update({ id: p.id, status: p.status }), p.status === 'won' ? 'Converted to client' : `Moved to ${s.label}`, "Couldn't change the stage")) backTo(`/leads/${p.id}`);
  };

  return (
    <Screen scroll edges={['bottom']} className="gap-4 pt-6">
      <SheetHeader title="Community group" sub={p.name} closeLabel="Cancel" />
      <Text className="text-sm text-muted">Before you {p.then ? 'contact this lead' : `move it to ${leadStatus(p.status).label}`}, create its WhatsApp group in this community and name it with the client ID.{p.then ? ' The lead then moves to Contacted.' : ''}</Text>
      {/* A new lead confirms conversion here, not in a dialog: a dialog still closing when this sheet opens can block it on iOS. */}
      {p.status === 'won' && (
        <Text className="text-sm text-danger">{`Converting makes ${clientId ? `client ${clientId}` : 'their client record'} active and emails ${p.name} a welcome message. The email can't be unsent.`}</Text>
      )}
      <Card className="gap-3 p-4">
        <View className="gap-0.5">
          <Text className="text-caption text-muted">COMMUNITY</Text>
          <Text className="font-body-semibold">{BRAND_COMMUNITY_NAMES[brand] || BRAND_COMMUNITY_NAMES.panigrahna}</Text>
        </View>
        {clientId ? (
          <Pressable onPress={copy} accessibilityLabel={`Client ID ${clientId}. Copy`} className="flex-row items-center gap-3">
            <View className="flex-1 gap-0.5">
              <Text className="text-caption text-muted">CLIENT ID</Text>
              <Text className="font-body-semibold tabular-nums">{clientId}</Text>
            </View>
            <Copy size={18} color={theme['accent-ink']} />
          </Pressable>
        ) : (
          <View className="gap-0.5">
            <Text className="text-caption text-muted">CLIENT ID</Text>
            <Text className="text-sm text-danger">Not assigned yet. Ask an admin to check this lead before you name the group.</Text>
          </View>
        )}
      </Card>
      <View className="flex-row items-center gap-3">
        <Text className="flex-1 font-body-medium">I have created the group</Text>
        <Toggle value={done} onValueChange={setDone} label="I have created the group" />
      </View>
      <Button title={p.then === 'call' ? 'Call now' : p.then === 'whatsapp' ? 'Open WhatsApp' : p.status === 'won' ? 'Convert to client' : 'Confirm'} loading={isLoading} disabled={!done || !clientId} onPress={confirm} />
    </Screen>
  );
}
