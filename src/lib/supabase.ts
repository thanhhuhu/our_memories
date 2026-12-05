import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const rawUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
// Keep only "https://xxxx.supabase.co" even if a path like /rest/v1/ was pasted.
const url = rawUrl ? new URL(rawUrl).origin : undefined;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY?.trim();

/**
 * `null` when the env vars are missing → the app runs in local demo mode.
 * See `.env.example` and README.
 */
export const supabase =
  url && key
    ? createClient(url, key, {
        auth: {
          // Web uses localStorage automatically; native needs AsyncStorage.
          storage: Platform.OS === 'web' ? undefined : AsyncStorage,
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: Platform.OS === 'web',
        },
      })
    : null;

export const PHOTO_BUCKET = 'photos';
