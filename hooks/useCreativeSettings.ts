import { useState, useEffect, useMemo, useCallback } from 'react';
import { GoogleGenAI } from '@google/genai';

export interface CreativeSettings {
  customApiKeys: string[];
  currentApiKeyIndex: number;
}

const STORAGE_KEY = 'bmsCreativeApiSettings';

export function useCreativeSettings() {
  const [settings, setSettings] = useState<CreativeSettings>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        // Basic validation
        if (Array.isArray(parsed.customApiKeys) && typeof parsed.currentApiKeyIndex === 'number') {
          return parsed;
        }
      }
    } catch (error) {
      console.error("Failed to parse creative settings from localStorage", error);
    }
    // Default settings
    return {
      customApiKeys: [],
      currentApiKeyIndex: 0,
    };
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch (error) {
      console.error("Failed to save creative settings to localStorage", error);
    }
  }, [settings]);

  const setCreativeApiKeys = (keys: string[]) => {
    setSettings(prev => {
      const newIndex = Math.max(0, Math.min(prev.currentApiKeyIndex, keys.length - 1));
      return { ...prev, customApiKeys: keys, currentApiKeyIndex: newIndex };
    });
  };

  const rotateCreativeApiKey = useCallback(() => {
    setSettings(prev => {
      const validKeys = prev.customApiKeys.filter(k => k.trim() !== '');
      if (validKeys.length <= 1) {
        return prev; // No rotation possible.
      }
      const nextIndex = (prev.currentApiKeyIndex + 1) % prev.customApiKeys.length;
      console.log(`Rotating Creative API key from index ${prev.currentApiKeyIndex} to ${nextIndex}`);
      return { ...prev, currentApiKeyIndex: nextIndex };
    });
  }, []);

  const effectiveCreativeApiKey = useMemo(() => {
    const keys = settings.customApiKeys;
    const index = settings.currentApiKeyIndex;
    if (keys && keys.length > 0 && index >= 0 && index < keys.length) {
      return keys[index];
    }
    return ''; // No custom key available
  }, [settings]);

  const geminiServiceForCreative = useMemo(() => {
    if (!effectiveCreativeApiKey) {
      return null;
    }
    try {
      return new GoogleGenAI({ apiKey: effectiveCreativeApiKey });
    } catch (error) {
      console.error("Failed to initialize Creative Gemini AI Client:", error);
      return null;
    }
  }, [effectiveCreativeApiKey]);
  
  const testApiKey = useCallback(async (key: string): Promise<boolean> => {
    if (!key.trim()) {
      return false;
    }
    try {
      const testService = new GoogleGenAI({ apiKey: key });
      await testService.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: 'test',
          config: {
            thinkingConfig: { thinkingBudget: 0 },
            maxOutputTokens: 1,
          }
      });
      return true;
    } catch (error: any) {
      const errorMessage = String(error?.message || error);
      // A 429 "RESOURCE_EXHAUSTED" error means the API key is valid but has hit a rate limit.
      // For the purpose of a validity test, this should be considered a success.
      if (errorMessage.includes('RESOURCE_EXHAUSTED') || errorMessage.includes('429')) {
        console.warn(`API Key test indicates a rate limit was hit. The key is valid. Treating as success for validation purposes.`);
        return true;
      }
      console.error(`API Key test failed:`, error);
      return false;
    }
  }, []);

  return {
    creativeSettings: settings,
    setCreativeApiKeys,
    rotateCreativeApiKey,
    effectiveCreativeApiKey,
    geminiServiceForCreative,
    testApiKey,
  };
}