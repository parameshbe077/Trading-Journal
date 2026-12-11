import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';

// The web apiKey identifies this Firebase project. It is not a secret.
// Access to journal data is enforced by firestore.rules, not by hiding this key.
const firebaseConfig = {
  apiKey: 'AIzaSyBlOpIsD3c-w3s-wD5MCOM3xEEssXeHNNs',
  authDomain: 'journal-98842.firebaseapp.com',
  projectId: 'journal-98842',
  storageBucket: 'journal-98842.firebasestorage.app',
  messagingSenderId: '924202206111',
  appId: '1:924202206111:web:76d2c3b4b94eb0e33bf3aa',
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
