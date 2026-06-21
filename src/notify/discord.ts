/**
 * Discord notification + approval transport.
 *
 * Connects as a bot over the outbound gateway (no public URL needed), posts
 * notifications to a channel, and renders approval messages with Approve/Reject
 * buttons. Button clicks invoke the registered approval handler.
 */
import {
  Client,
  GatewayIntentBits,
  Events,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  type TextBasedChannel,
  type SendableChannels,
} from 'discord.js';
import { env, discordEnabled } from '../config/env';
import { log } from '../utils/logger';

export type ApprovalHandler = (
  approvalId: number,
  decision: 'approve' | 'reject',
) => Promise<void>;

let client: Client | null = null;
let channel: SendableChannels | null = null;
let approvalHandler: ApprovalHandler | null = null;
let starting: Promise<void> | null = null;

export function onApproval(handler: ApprovalHandler): void {
  approvalHandler = handler;
}

/** Connects the bot and resolves the target channel. Safe no-op if disabled. */
export async function startNotifier(): Promise<void> {
  if (!discordEnabled) {
    log.warn('Discord disabled (set DISCORD_BOT_TOKEN + DISCORD_CHANNEL_ID to enable)');
    return;
  }
  if (starting) return starting;

  starting = (async () => {
    client = new Client({ intents: [GatewayIntentBits.Guilds] });

    client.on(Events.InteractionCreate, async (interaction) => {
      if (!interaction.isButton()) return;
      const [decision, idStr] = interaction.customId.split(':');
      const approvalId = Number(idStr);
      if (decision !== 'approve' && decision !== 'reject') return;
      try {
        await interaction.deferUpdate();
        if (approvalHandler) await approvalHandler(approvalId, decision);
        const tag = decision === 'approve' ? '✅ Approved' : '❌ Rejected';
        await interaction.editReply({
          content: `${interaction.message.content}\n\n— ${tag}`,
          components: [],
        });
      } catch (err) {
        log.error({ err, customId: interaction.customId }, 'discord approval failed');
      }
    });

    await client.login(env.DISCORD_BOT_TOKEN as string);
    await new Promise<void>((resolve) => client!.once(Events.ClientReady, () => resolve()));

    const ch = await client.channels.fetch(env.DISCORD_CHANNEL_ID as string);
    if (ch && ch.isTextBased() && 'send' in ch) {
      channel = ch as SendableChannels;
      log.info('discord notifier ready');
    } else {
      log.error('DISCORD_CHANNEL_ID is not a sendable text channel');
    }
  })();

  return starting;
}

export async function sendNotification(text: string): Promise<void> {
  if (!channel) {
    log.info({ text }, '[discord disabled] notification');
    return;
  }
  await channel.send({ content: text });
}

export async function sendApprovalCard(approvalId: number, text: string): Promise<void> {
  if (!channel) {
    log.info({ approvalId, text }, '[discord disabled] approval card');
    return;
  }
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`approve:${approvalId}`).setLabel('Approve').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`reject:${approvalId}`).setLabel('Reject').setStyle(ButtonStyle.Danger),
  );
  await channel.send({ content: text, components: [row] });
}

// `TextBasedChannel` import kept for type clarity of fetched channels.
export type { TextBasedChannel };
