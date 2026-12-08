import * as Linking from 'expo-linking';
import * as Haptics from 'expo-haptics';
import type { PhoneActionPayload } from '../types';

/**
 * Ejecuta acciones reales en el iPhone ordenadas por voz a través de URL Schemes de iOS
 * y el puente oficial de Atajos de Apple (shortcuts://run-shortcut).
 */
export async function executePhoneAction(action: PhoneActionPayload): Promise<{
  ok: boolean;
  label: string;
}> {
  await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

  const destino = action.destino.trim();
  const mensaje = action.mensaje?.trim() ?? '';
  const asunto = action.asunto?.trim() ?? '';

  let url = '';
  let label = '';

  switch (action.tipo) {
    case 'llamar': {
      const cleanPhone = destino.replace(/[^\d+]/g, '');
      url = `tel:${cleanPhone}`;
      label = `Llamando a ${destino}`;
      break;
    }
    case 'whatsapp': {
      const cleanPhone = destino.replace(/[^\d]/g, '');
      const textParam = mensaje ? `&text=${encodeURIComponent(mensaje)}` : '';
      url = cleanPhone
        ? `whatsapp://send?phone=${cleanPhone}${textParam}`
        : `whatsapp://send?text=${encodeURIComponent(mensaje)}`;
      label = `Abriendo WhatsApp (${destino || 'mensaje'})`;
      break;
    }
    case 'sms': {
      const cleanPhone = destino.replace(/[^\d+]/g, '');
      url = `sms:${cleanPhone}${mensaje ? `&body=${encodeURIComponent(mensaje)}` : ''}`;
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
      label = `Abriendo Mapas: ${destino}`;
      break;
    }
    case 'spotify': {
      url = `spotify://search/${encodeURIComponent(destino)}`;
      label = `Buscando en Spotify: ${destino}`;
      break;
    }
    case 'youtube': {
      url = `https://www.youtube.com/results?search_query=${encodeURIComponent(destino)}`;
      label = `Buscando en YouTube: ${destino}`;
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
    // Fallback web para WhatsApp si no está instalado el esquema directo
    if (action.tipo === 'whatsapp') {
      const cleanPhone = destino.replace(/[^\d]/g, '');
      await Linking.openURL(
        `https://wa.me/${cleanPhone}?text=${encodeURIComponent(mensaje)}`
      );
      return { ok: true, label };
    }
    return { ok: false, label: `No se pudo abrir: ${label}` };
  }
}
