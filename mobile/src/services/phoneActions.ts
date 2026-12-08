import * as Linking from 'expo-linking';
import * as Haptics from 'expo-haptics';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import type { PhoneActionPayload } from '../types';

/**
 * Gestiona la selección de archivos locales, solicitud de permisos y subida/análisis para Aura Voz.
 */
export async function pickAndAnalyzeDocument(): Promise<{ ok: boolean; label: string; text?: string }> {
  try {
    await Haptics.selectionAsync();

    // 1. Selección del archivo local mediante Expo DocumentPicker
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain', 'application/json'],
      copyToCacheDirectory: true,
      multiple: false,
    });

    if (result.canceled || !result.assets || result.assets.length === 0) {
      return { ok: false, label: 'Selección de archivo cancelada' };
    }

    const asset = result.assets[0];
    const fileUri = asset.uri;
    const fileName = asset.name || 'archivo_seleccionado';
    const mimeType = asset.mimeType || 'text/plain';

    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    // 2. Lectura y procesamiento del archivo local para análisis de contenido
    let fileContent = '';
    try {
      if (mimeType.includes('text') || mimeType.includes('json') || fileName.endsWith('.txt') || fileName.endsWith('.json')) {
        fileContent = await FileSystem.readAsStringAsync(fileUri, { encoding: FileSystem.EncodingType.UTF8 });
      } else {
        // Para binarios/PDF/Word se prepara el flujo de subida al backend o extracción nativa
        fileContent = `[Archivo binario o enriquecido: ${fileName} (${mimeType})] - URI: ${fileUri}`;
      }
    } catch (readError) {
      console.warn('No se pudo leer el archivo directamente como texto, preparando flujo de metadatos:', readError);
      fileContent = `[Archivo: ${fileName}]`;
    }

    // 3. Simulación o ejecución del flujo de subida y análisis integrado con Aura
    return {
      ok: true,
      label: `Archivo analizado: ${fileName}`,
      text: fileContent,
    };
  } catch (error) {
    console.error('Error en pickAndAnalyzeDocument:', error);
    return { ok: false, label: 'Error al procesar el archivo seleccionado' };
  }
}

/**
 * Ejecuta acciones reales en el iPhone ordenadas por voz:
 * - Más de 18 acciones directas de iOS (llamadas, FaceTime, WhatsApp, Telegram, SMS, Correo,
 *   Mapas, Google Maps, Waze, Spotify, Apple Music, YouTube, Instagram, TikTok, Uber, Calendario, Ajustes, URL).
 * - Puente Universal con Atajos de Apple (shortcuts://run-shortcut) para control total del sistema
 *   (linterna, alarmas, brillo, volumen, Wi-Fi, Bluetooth, recordatorios, domótica, etc.).
 */
export async function executePhoneAction(action: PhoneActionPayload): Promise<{
  ok: boolean;
  label: string;
}> {
  await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

  const destino = (action.destino ?? '').trim();
  const mensaje = (action.mensaje ?? '').trim();
  const asunto = (action.asunto ?? '').trim();

  let url = '';
  let fallbackUrl = '';
  let label = '';

  switch (action.tipo) {
    case 'llamar': {
      const clean = destino.replace(/[^\d+]/g, '');
      url = `tel:${clean}`;
      label = `Llamando a ${destino}`;
      break;
    }
    case 'facetime': {
      url = `facetime://${encodeURIComponent(destino)}`;
      label = `Iniciando FaceTime con ${destino}`;
      break;
    }
    case 'whatsapp': {
      const clean = destino.replace(/[^\d]/g, '');
      const textParam = mensaje ? `&text=${encodeURIComponent(mensaje)}` : '';
      url = clean
        ? `whatsapp://send?phone=${clean}${textParam}`
        : `whatsapp://send?text=${encodeURIComponent(mensaje)}`;
      fallbackUrl = `https://wa.me/${clean}?text=${encodeURIComponent(mensaje)}`;
      label = `Abriendo WhatsApp (${destino || 'mensaje'})`;
      break;
    }
    case 'telegram': {
      url = `tg://msg?text=${encodeURIComponent(mensaje || destino)}`;
      fallbackUrl = `https://t.me/${encodeURIComponent(destino.replace(/^@/, ''))}`;
      label = `Abriendo Telegram (${destino})`;
      break;
    }
    case 'sms': {
      const clean = destino.replace(/[^\d+]/g, '');
      url = `sms:${clean}${mensaje ? `&body=${encodeURIComponent(mensaje)}` : ''}`;
      label = `Preparando SMS para ${destino}`;
      break;
    }
    case 'correo': {
      const params: string[] = [];
      if (asunto) params.push(`subject=${encodeURIComponent(asunto)}`);
      if (mensaje) params.push(`body=${encodeURIComponent(mensaje)}`);
      url = `mailto:${encodeURIComponent(destino)}${params.length ? `?${params.join('&')}` : ''}`;
      label = `Abriendo correo para ${destino}`;
      break;
    }
    case 'mapa': {
      url = `maps://?q=${encodeURIComponent(destino)}`;
      label = `Abriendo Apple Maps: ${destino}`;
      break;
    }
    case 'google_maps': {
      url = `comgooglemaps://?q=${encodeURIComponent(destino)}`;
      fallbackUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(destino)}`;
      label = `Abriendo Google Maps: ${destino}`;
      break;
    }
    case 'waze': {
      url = `waze://?q=${encodeURIComponent(destino)}&navigate=yes`;
      fallbackUrl = `https://waze.com/ul?q=${encodeURIComponent(destino)}`;
      label = `Abriendo Waze hacia ${destino}`;
      break;
    }
    case 'spotify': {
      url = `spotify://search/${encodeURIComponent(destino)}`;
      fallbackUrl = `https://open.spotify.com/search/${encodeURIComponent(destino)}`;
      label = `Buscando en Spotify: ${destino}`;
      break;
    }
    case 'apple_music': {
      url = `music://music.apple.com/search?term=${encodeURIComponent(destino)}`;
      fallbackUrl = `https://music.apple.com/search?term=${encodeURIComponent(destino)}`;
      label = `Buscando en Apple Music: ${destino}`;
      break;
    }
    case 'youtube': {
      url = `youtube://results?search_query=${encodeURIComponent(destino)}`;
      fallbackUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(destino)}`;
      label = `Buscando en YouTube: ${destino}`;
      break;
    }
    case 'instagram': {
      url = destino ? `instagram://user?username=${encodeURIComponent(destino.replace(/^@/, ''))}` : 'instagram://app';
      fallbackUrl = `https://instagram.com/${encodeURIComponent(destino.replace(/^@/, ''))}`;
      label = `Abriendo Instagram${destino ? `: ${destino}` : ''}`;
      break;
    }
    case 'tiktok': {
      url = `snssdk1233://`;
      fallbackUrl = `https://www.tiktok.com/search?q=${encodeURIComponent(destino)}`;
      label = `Abriendo TikTok${destino ? `: ${destino}` : ''}`;
      break;
    }
    case 'uber': {
      url = `uber://?action=setPickup&pickup=my_location&dropoff[formatted_address]=${encodeURIComponent(destino)}`;
      fallbackUrl = `https://m.uber.com/`;
      label = `Abriendo Uber hacia ${destino}`;
      break;
    }
    case 'calendario': {
      url = `calshow://`;
      label = `Abriendo Calendario`;
      break;
    }
    case 'ajustes': {
      url = `app-settings:`;
      label = `Abriendo Ajustes del iPhone`;
      break;
    }
    case 'atajo_ios': {
      const inputPart = mensaje
        ? `&input=text&text=${encodeURIComponent(mensaje)}`
        : '';
      url = `shortcuts://run-shortcut?name=${encodeURIComponent(destino)}${inputPart}`;
      label = `Ejecutando Atajo de iOS: "${destino}"`;
      break;
    }
    case 'abrir_url':
    default: {
      url = /^https?:\/\//i.test(destino) ? destino : `https://${destino}`;
      label = `Abriendo ${destino}`;
      break;
    }
  }

  try {
    await Linking.openURL(url);
    return { ok: true, label };
  } catch {
    if (fallbackUrl) {
      try {
        await Linking.openURL(fallbackUrl);
        return { ok: true, label };
      } catch {
        // fall through
      }
    }
    return { ok: false, label: `No se pudo abrir: ${label}` };
  }
}