import { firebaseConfig, FIREBASE_SDK_VERSION, isFirebaseConfigured } from "./firebase-config.js";

const SDK_VERSION = FIREBASE_SDK_VERSION;
let contextPromise;

async function getContext() {
  if (!isFirebaseConfigured()) throw new Error("尚未設定 Firebase 網頁應用程式。請依 README 設定 js/firebase-config.js。");
  if (!contextPromise) {
    contextPromise = Promise.all([
      import(`https://www.gstatic.com/firebasejs/${SDK_VERSION}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${SDK_VERSION}/firebase-auth.js`)
    ]).then(async ([appSdk, authSdk]) => {
      const app = appSdk.getApps().length ? appSdk.getApp() : appSdk.initializeApp(firebaseConfig);
      const auth = authSdk.getAuth(app);
      await authSdk.setPersistence(auth, authSdk.browserLocalPersistence);
      return { auth, ...authSdk };
    }).catch(error => {
      contextPromise = null;
      throw error;
    });
  }
  return contextPromise;
}

export async function getCurrentGoogleUser() {
  if (!isFirebaseConfigured()) return null;
  const { auth, getRedirectResult, onAuthStateChanged } = await getContext();
  await getRedirectResult(auth);
  return new Promise((resolve, reject) => {
    let unsubscribe;
    unsubscribe = onAuthStateChanged(auth, user => {
      unsubscribe();
      resolve(user);
    }, error => {
      unsubscribe?.();
      reject(error);
    });
  });
}

export async function signInWithGoogle() {
  const { auth, GoogleAuthProvider, signInWithPopup, signInWithRedirect } = await getContext();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  try {
    return (await signInWithPopup(auth, provider)).user;
  } catch (error) {
    if (["auth/popup-blocked", "auth/operation-not-supported-in-this-environment"].includes(error.code)) {
      await signInWithRedirect(auth, provider);
      return null;
    }
    throw error;
  }
}

export async function signOutGoogle() {
  if (!isFirebaseConfigured()) return;
  const { auth, signOut } = await getContext();
  await signOut(auth);
}
