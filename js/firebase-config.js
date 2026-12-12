// Copy the Firebase Web app config from Firebase Console > Project settings > General.
// This client config is public; protect data with Authentication and Firestore Security Rules.
export const FIREBASE_SDK_VERSION = "12.6.0";
export const firebaseAppCheckSiteKey = "6LfhbkUuAAAAAO3VZKDczQ08eiWcZEE_oxkrjlnP";

export const firebaseConfig = {
  apiKey: "AIzaSyAREKzXbKorHjt-NLkqQ2JIMXbdPEVGguY",
  authDomain: "linkkeeper-e4597.firebaseapp.com",
  projectId: "linkkeeper-e4597",
  storageBucket: "linkkeeper-e4597.firebasestorage.app",
  messagingSenderId: "1051933122563",
  appId: "1:1051933122563:web:95c08d9223aacdcccd2e36"
};

export function isFirebaseConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.appId);
}
