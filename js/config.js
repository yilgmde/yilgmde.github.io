/* ============================================================
   Yilgmdé : réglages du site
   C'est le seul fichier à modifier pour la mise en service.
   ============================================================ */
window.YILGMDE_CONFIG = {

  /* 1. Adresse de l'application Web Google Apps Script (se termine par /exec).
        Laissez vide pour le mode démo : les commandes restent sur le téléphone. */
  scriptUrl: 'https://script.google.com/macros/s/AKfycbxxqi4OJKIi9RaXON78RyoQMUmG5vfAQ3Tne37HXITtCjo0JE-UCxpGgbufk_C1LNtx/exec',

  /* 2. Contacts Yilgmdé */
  whatsapp: '22657050085',          // numéro WhatsApp, format international sans + ni espaces
  telephone: '+226 57 05 00 85',    // affiché et utilisé pour le bouton « Appeler »
  email: 'yilgmde@gmail.com',

  /* 3. Zone desservie (lancement pilote) */
  ville: 'Ouagadougou',
  quartiers: [
    '1200 Logements', 'Balkuy', 'Bassinko', 'Bendogo', 'Bonheur Ville', 'Cissin',
    'Cité An II', 'Cité An III', 'Dagnoën', 'Dapoya', 'Dassasgho', 'Gounghin',
    'Hamdalaye', 'Kalgondin', 'Kamsonghin', 'Karpala', 'Kilwin', 'Kossodo',
    'Koulouba', 'Larlé', 'Nioko', 'Nonsin', 'Ouaga 2000', 'Ouidi', 'Paspanga',
    'Patte d\'Oie', 'Pissy', 'Rimkiéta', 'Saaba', 'Samandin', 'Somgandé',
    'Taabtenga', 'Tampouy', 'Tanghin', 'Wayalghin', 'Wemtenga', 'Yamtenga',
    'Zagtouli', 'Zogona', 'Zone du Bois'
  ],

  /* 4. Créneaux proposés (heure de début pour masquer les créneaux passés) */
  creneaux: [
    { id: 'matin',  label: 'Matin',          heures: '7 h – 10 h',  debut: 7 },
    { id: 'midi',   label: 'Fin de matinée', heures: '10 h – 13 h', debut: 10 },
    { id: 'aprem',  label: 'Après-midi',     heures: '15 h – 18 h', debut: 15 },
    { id: 'soir',   label: 'Soir',           heures: '18 h – 20 h', debut: 18 }
  ],
  joursFermes: [],        // 0 = dimanche, 1 = lundi… ex. [0] pour fermer le dimanche
  joursAffiches: 10,      // nombre de jours proposés à partir d'aujourd'hui
  delaiMinHeures: 2,      // délai minimum avant un créneau le jour même

  /* 5. Textes à valider par le client */
  paiement: 'Paiement à la livraison ou en fin de prestation, en espèces ou par mobile money.',
  delaiContact: 'Nous vous appelons ou vous écrivons sur WhatsApp pour confirmer.',

  /* 6. Comptes clients : numéro de téléphone + code à 6 chiffres
        'auto' : les comptes s'ouvrent tout seuls dès que l'envoi des codes est réglé
                 dans Google Apps Script (propriété SMS_MODE) ; false : jamais de compte. */
  comptes: 'auto',
  compteObligatoire: true   // true : créer son compte avant d'utiliser l'appli (le site reste ouvert si les codes ne partent pas)
};
