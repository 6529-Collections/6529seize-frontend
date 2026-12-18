import safeCollectingMessages from "@/i18n/messages/safeCollecting.fr-FR.json";
import displayTimeZoneMessages from "@/i18n/messages/displayTimeZone.fr-FR.json";
import shareDropsImageMessages from "@/i18n/messages/shareDropsImage.fr-FR.json";
import delegationTapGuideMessages from "@/i18n/messages/delegationTapGuide.fr-FR.json";
import networkTdhConsolidationMessages from "@/i18n/messages/networkTdhConsolidation.fr-FR.json";
import identityMoveMessages from "@/i18n/messages/identityMove.fr-FR.json";
import safeCollectingNetworkMessages from "@/i18n/messages/safeCollectingNetwork.fr-FR.json";
import { FR_FR_DROP_METADATA_MESSAGES } from "@/i18n/messages/drop-metadata";
import { FR_SUBMISSION_DISCOVERY_MESSAGES } from "@/i18n/messages/submission-discovery";
import { FR_FR_DROP_REQUIREMENT_MESSAGES } from "@/i18n/messages/drop-requirements";
import artworkShareMessages from "@/i18n/messages/artworkShare.fr-FR.json";
import explainedKitMessages from "@/i18n/messages/explainedKit.fr-FR.json";
import explainedHubMessages from "@/i18n/messages/explainedHub.fr-FR.json";
import explainedTdhOverviewMessages from "@/i18n/messages/explainedTdhOverview.fr-FR.json";
import explainedTdhCheckMessages from "@/i18n/messages/explainedTdhCheck.fr-FR.json";
import explainedTdhDayMessages from "@/i18n/messages/explainedTdhDay.fr-FR.json";
import explainedTdhHowMessages from "@/i18n/messages/explainedTdhHow.fr-FR.json";
import explainedTdhWalletsMessages from "@/i18n/messages/explainedTdhWallets.fr-FR.json";
import explainedTdhDesignMessages from "@/i18n/messages/explainedTdhDesign.fr-FR.json";
import explainedTdhProofsMessages from "@/i18n/messages/explainedTdhProofs.fr-FR.json";
import profileCmsAgentMessages from "@/i18n/messages/profileCmsAgent.fr-FR.json";
import studioTemplateDescriptions from "@/i18n/messages/studioTemplateDescriptions.fr-FR.json";
import profileCmsStudioUploadMessages from "@/i18n/messages/profileCmsStudioUpload.fr-FR.json";
import studioWalletImportMessages from "@/i18n/messages/studioWalletImport.fr-FR.json";
import { FR_FR_DROP_REACTION_MESSAGES } from "@/i18n/messages/drop-reactions";
import { FR_FR_NEW_VERSION_TOAST_MESSAGES } from "@/i18n/messages/new-version-toast";
import { FR_FR_GLOBAL_ERROR_MESSAGES } from "@/i18n/messages/global-error";
import { FR_FR_MAPPING_TOOL_MESSAGES } from "@/i18n/messages/mapping-tools";
import { FR_FR_QR_SCANNER_MESSAGES } from "@/i18n/messages/qr-scanner";
import { FR_FR_CAPACITOR_CONNECT_MESSAGES } from "@/i18n/messages/capacitor-connect";
import { FR_FR_PAGINATION_MESSAGES } from "@/i18n/messages/pagination";
import { FR_FR_DATE_COUNTDOWN_MESSAGES } from "@/i18n/messages/date-countdown";
import { FR_FR_THE_MEMES_COLLECTORS_MESSAGES } from "@/i18n/messages/the-memes-collectors";
import { FR_FR_TRANSFER_MESSAGES } from "@/i18n/messages/transfer";
import { FR_FR_THE_MEMES_MINT_SUCCESS_MESSAGES } from "@/i18n/messages/the-memes-mint-success";
import { FR_FR_THE_MEMES_MINT_PROGRESS_MESSAGES } from "@/i18n/messages/the-memes-mint-progress";
import stormComposerFrMessages from "@/i18n/messages/stormComposer.fr-FR.json";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import profileCmsStudioMessages from "@/i18n/messages/profileCmsStudio.fr-FR.json";

const LOADING_LABEL = "Chargement…";

export const FR_FR_MESSAGES = {
  "desktop.home.playArtwork": "Lire l’œuvre",
  "desktop.home.stopArtwork": "Arrêter l’œuvre",
  "rep.categories.validation.unavailable":
    "Ce nom de catégorie ne peut pas être utilisé. Essayez un autre nom.",
  "waves.drops.searchModal.result.emoji": "Émoji {shortcode}",
  "waves.discovery.activeSubmissions.one": "{count} soumission active",
  "waves.discovery.activeSubmissions.other": "{count} soumissions actives",
  "waves.historyGap.load": "Charger d’autres messages",
  "waves.historyGap.loaded": "Autres messages chargés",
  "waves.historyGap.loading": "Chargement d’autres messages…",
  "waves.historyGap.retry": "Impossible de charger les messages. Réessayer",

  "waves.myVotes.sort": "Trier par",
  "waves.myVotes.select": "Sélectionner",
  "waves.myVotes.yourVotesInCredit": "Vos votes en {credit}",
  "waves.myVotes.maxRating": "{label} {value}",
  "waves.myVotes.doneSelecting": "Terminé",
  "waves.myVotes.sort.voteAmount": "Votre nombre de votes",
  "waves.myVotes.sort.leaderboard": "Position au classement",
  "waves.myVotes.sort.lastVoted": "Dernier vote",
  "e2ee.profile.view": "Voir le profil de {name}",
  "e2ee.profile.viewUnknown": "Voir le profil",
  "e2ee.profile.level": "Niveau {level}",
  ...safeCollectingMessages,
  ...displayTimeZoneMessages,
  ...shareDropsImageMessages,
  ...delegationTapGuideMessages,
  ...networkTdhConsolidationMessages,
  "waves.sidebar.rightPanel.followers.label": "Membres",
  "waves.sidebar.rightPanel.followers.open": "Afficher les membres",
  "waves.sidebar.rightPanel.followers.loading":
    "Chargement du nombre de membres…",
  "waves.sidebar.rightPanel.followers.unavailable":
    "Nombre de membres indisponible.",
  "waves.sidebar.rightPanel.followers.count": "Membres : {count}.",
  ...identityMoveMessages,
  ...safeCollectingNetworkMessages,
  ...FR_SUBMISSION_DISCOVERY_MESSAGES,
  ...FR_FR_DROP_REQUIREMENT_MESSAGES,
  ...FR_FR_DROP_METADATA_MESSAGES,
  "profile.subscriptions.noAllocation": "Aucune allocation d’abonnement",
  "singleDrop.share": "Partager",
  "singleDrop.shareLabel": "Partager le drop",
  "singleDrop.shared": "Lien partagé",
  "singleDrop.close": "Fermer",
  "singleDrop.closeLabel": "Fermer le panneau",
  "singleDrop.loading": LOADING_LABEL,
  "singleDrop.loadError": "Impossible de charger ce contenu.",
  "singleDrop.showChat": "Afficher le chat",
  "singleDrop.hideChat": "Masquer le chat",
  "singleDrop.chatLabel": "Chat du drop",
  "singleDrop.closeChat": "Fermer le chat",
  ...artworkShareMessages,
  ...explainedKitMessages,
  ...explainedHubMessages,
  ...explainedTdhOverviewMessages,
  ...explainedTdhCheckMessages,
  ...explainedTdhDayMessages,
  ...explainedTdhHowMessages,
  ...explainedTdhWalletsMessages,
  ...explainedTdhDesignMessages,
  ...explainedTdhProofsMessages,
  ...profileCmsStudioMessages,
  ...profileCmsAgentMessages,
  ...studioTemplateDescriptions,
  ...profileCmsStudioUploadMessages,
  ...studioWalletImportMessages,
  "profileCms.builder.gallery.snapshot.required":
    "Demandez et vérifiez un instantané des portefeuilles avant d’enregistrer ou de publier cette galerie.",
  "profileCms.builder.publish.savedNotCurrent":
    "Cette publication signée est enregistrée, mais ce n’est pas le site actif. Consultez l’historique des versions avant de modifier le site.",
  "profileCms.builder.gallery.snapshot.warning.unmeasuredImages":
    "Les dimensions de certaines images n’ont pas pu être vérifiées. Ces œuvres conservent leurs informations NFT sans image dans la publication. Actualisez l’instantané pour réessayer.",
  "profileCms.builder.json.pending":
    "Appliquez ou abandonnez vos modifications JSON avant d’enregistrer ou de publier.",
  "profileCms.builder.json.reviewPending": "Examiner les modifications JSON",
  "profileCms.builder.json.discardPending": "Abandonner les modifications JSON",
  "profileCms.builder.history.actionFailed":
    "Impossible de mettre le site à jour. Actualisez l’historique des versions et réessayez.",
  "profileCms.builder.gallery.snapshot.warning.unresolvedWallets":
    "Certains portefeuilles n’ont pas pu être identifiés et sont exclus de cet instantané.",
  "profileCms.builder.gallery.snapshot.warning.truncated":
    "La limite d’œuvres de l’instantané a été atteinte. Certaines œuvres indexées ne sont pas affichées.",
  "profileCms.builder.api.serverValidationInvalid":
    "La validation du serveur a détecté des problèmes bloquants dans ce paquet.",
  "profileCms.builder.drafts.title": "Brouillons enregistrés",
  "profileCms.builder.drafts.refresh": "Actualiser les brouillons",
  "profileCms.builder.drafts.loading": "Chargement des brouillons…",
  "profileCms.builder.drafts.failed":
    "Impossible de charger les brouillons enregistrés.",
  "profileCms.builder.drafts.empty": "Aucun brouillon enregistré.",
  "profileCms.builder.drafts.version": "Version {version}",
  "profileCms.builder.drafts.load": "Charger",
  "profileCms.builder.drafts.status.draft": "Brouillon",
  "profileCms.builder.drafts.status.validating": "Validation en cours",
  "profileCms.builder.drafts.status.published": "Publié",
  "profileCms.builder.drafts.status.failed": "Échec",
  "profileCms.builder.drafts.status.archived": "Archivé",
  "profileCms.builder.drafts.status.superseded": "Remplacé",
  "profileCms.builder.drafts.loadFailed":
    "Impossible de charger ce brouillon dans l’éditeur.",
  "profileCms.builder.publish.title": "Publier",
  "profileCms.builder.publish.description":
    "Enregistrez, validez, envoyez vers un stockage décentralisé, signez avec votre portefeuille, puis publiez ce paquet comme site principal de votre profil.",
  "profileCms.builder.publish.publish": "Publier le site",
  "profileCms.builder.publish.publishing": "Publication en cours…",
  "profileCms.builder.publish.retry": "Réessayer",
  "profileCms.builder.publish.reSign": "Signer à nouveau",
  "profileCms.builder.publish.walletRequired":
    "Connectez un portefeuille lié à ce profil pour signer la publication.",
  "profileCms.builder.publish.safeNotice":
    "Portefeuille de contrat intelligent détecté. Votre portefeuille doit prendre en charge cette demande de signature. Sinon, utilisez un autre portefeuille autorisé pour ce profil.",
  "profileCms.builder.publish.success":
    "Publié. Le site de votre profil est accessible ici :",
  "profileCms.builder.publish.step.validate":
    "Enregistrer et valider le brouillon",
  "profileCms.builder.publish.step.upload": "Envoyer vers le stockage",
  "profileCms.builder.publish.step.sign": "Signer avec le portefeuille",
  "profileCms.builder.publish.step.publish": "Mettre le site en ligne",
  "profileCms.builder.publish.error.validationInvalid":
    "La validation du serveur a détecté des problèmes bloquants. Corrigez-les, puis publiez à nouveau.",
  "profileCms.builder.publish.error.saveFailed":
    "Impossible d’enregistrer le brouillon avant la publication.",
  "profileCms.builder.publish.error.validateFailed":
    "La demande de validation du serveur a échoué.",
  "profileCms.builder.publish.error.uploadFailed":
    "L’envoi du paquet vers le stockage décentralisé a échoué.",
  "profileCms.builder.publish.error.signatureRejected":
    "La demande de signature a été annulée dans votre portefeuille.",
  "profileCms.builder.publish.error.signatureFailed":
    "La signature a échoué. Vérifiez votre portefeuille et réessayez.",
  "profileCms.builder.publish.error.deadlineExpired":
    "La signature a expiré avant la publication. Signez à nouveau pour continuer.",
  "profileCms.builder.publish.error.publishConflict":
    "Le site publié a changé pendant cette tentative. Consultez l’historique des versions avant de publier à nouveau.",
  "profileCms.builder.publish.error.storagePending":
    "Le stockage permanent prépare encore l’accès à votre publication signée. Patientez, puis réessayez. Votre signature et la version enregistrée seront réutilisées.",
  "profileCms.builder.publish.signedPublication": "Publication signée",
  "profileCms.builder.publish.signedPublicationHash":
    "Empreinte du manifeste : {hash}",
  "profileCms.builder.publish.error.publishFailed":
    "La publication a échoué. Veuillez réessayer.",
  "profileCms.builder.history.title": "Historique des versions",
  "profileCms.builder.history.refresh": "Actualiser",
  "profileCms.builder.history.loading": LOADING_LABEL,
  "profileCms.builder.history.unavailable":
    "Connectez-vous en tant que propriétaire de ce profil pour voir les versions publiées.",
  "profileCms.builder.history.failed":
    "Impossible de charger l’historique des versions.",
  "profileCms.builder.history.empty": "Aucune version enregistrée.",
  "profileCms.builder.history.version": "Version {version}",
  "profileCms.builder.history.primary": "Principale",
  "profileCms.builder.history.rollback": "Définir comme principale",
  "profileCms.builder.history.rollbackFailed": "La restauration a échoué.",
  "profileCms.builder.history.confirm.title": "Confirmer la restauration",
  "profileCms.builder.history.confirm.body":
    "Rétablir la version {version} comme site principal de votre profil ? Cela remplace la version actuellement publiée.",
  "profileCms.builder.history.confirm.confirm": "Confirmer",
  "profileCms.builder.history.confirm.working": "Restauration en cours…",
  "profileCms.builder.history.confirm.cancel": "Annuler",
  "profileCms.builder.history.unpublish": "Dépublier le site",
  "profileCms.builder.history.unpublishConfirm":
    "Retirer ce site du profil public ? Ses versions enregistrées pourront toujours être restaurées.",
  "profileCms.builder.recovery.title":
    "Un brouillon non enregistré est disponible sur cet appareil.",
  "profileCms.builder.recovery.restore": "Récupérer le brouillon",
  "profileCms.builder.recovery.discard": "Supprimer la copie de récupération",
  "profileCms.builder.recovery.failed":
    "Ce navigateur n’a pas pu enregistrer de copie de récupération. Enregistrez un brouillon ou téléchargez le JSON avant de quitter.",
  "profileCms.builder.recovery.unsaved": "Modifications non enregistrées",
  "profileCms.builder.recovery.saved":
    "Toutes les modifications sont enregistrées",
  "profileCms.builder.recovery.leave":
    "Quitter l’éditeur avec des modifications non enregistrées ou une opération en cours ? Une copie de récupération est conservée si le stockage du navigateur est disponible.",
  "profileCms.builder.recovery.replace":
    "Remplacer le contenu actuel de l’éditeur ? Enregistrez ou téléchargez d’abord vos modifications.",
  "profileCms.builder.editor.advanced":
    "Ce paquet contient un site personnalisé. Utilisez JSON ou Agent pour le modifier en conservant toutes les pages et ressources.",
  "profileCms.builder.history.changed":
    "Le site public a été mis à jour. Les visiteurs verront le changement dans quelques secondes.",
  "profileCms.builder.publish.error.stale":
    "Le brouillon ou le portefeuille a changé. Relancez la publication.",
  "navigation.primary.loading.home": "Chargement de l’accueil",
  "navigation.primary.loading.discovery": "Chargement de la découverte",
  "navigation.primary.loading.network": "Chargement du réseau",
  "navigation.primary.loading.collections": "Chargement des collections",
  "navigation.primary.loading.notifications": "Chargement des notifications",
  "headerSearch.wave.byAuthor": "par {author}",
  "headerSearch.wave.serial": "Wave nº {serial}",
  "headerSearch.wave.label": "Wave",
  "waves.subwaves.accessWarning.title":
    "Les restrictions de la wave parente s’appliquent",
  "waves.subwaves.accessWarning.message":
    "Certains membres de ce groupe n’ont pas accès à la wave parente et ne pourront donc pas ouvrir cette sous-wave. Vous pouvez quand même utiliser ce groupe.",
  "waves.subwaves.accessWarning.continue": "Continuer quand même",
  "waves.subwaves.accessWarning.back": "Retour",
  "waves.subwaves.accessWarning.checkFailed":
    "Impossible de vérifier l’accès à la wave parente. Veuillez réessayer.",
  "network.groupInspection.bulkRep":
    "Donner du REP à tous les profils correspondant aux critères",
  "network.groupInspection.bulkNic":
    "Donner du NIC à tous les profils correspondant aux critères",
  "network.groupInspection.bulkActionsLabel": "Actions de notation groupée",
  "network.groupInspection.bulkRepSuccess": "REP distribué.",
  "network.groupInspection.bulkNicSuccess": "NIC distribué.",
  "network.groupInspection.source":
    "Source : filtres et liste manuelle facultative",
  "user.brain.sidebar.createdHeading": "Waves créées",
  "user.brain.sidebar.createdMobileHeading": "Créées",
  "user.brain.sidebar.recentlyActiveHeading": "Activité récente dans",
  "user.brain.sidebar.lastPost": "Dernière publication {time}",
  "user.brain.sidebar.noPostsByProfile": "Aucune publication par ce profil",
  "user.brain.sidebar.totalWavePosts.one":
    "{count} publication totale dans la Wave",
  "user.brain.sidebar.totalWavePosts.other":
    "{count} publications totales dans la Wave",
  "user.brain.sidebar.privateWave": "Wave privée",
  "user.brain.sidebar.loadingWaveActivity":
    "Chargement de l’activité du profil dans les Waves",
  "user.brain.sidebar.loadingMoreWaveActivity":
    "Chargement d’autres activités du profil dans les Waves",
  "user.brain.sidebar.desktopScrollRegionLabel": "Waves du Brain",
  "user.brain.sidebar.mobileStripLabel": "Waves du Brain",
  "user.brain.sidebar.createdEmpty": "Aucune Wave créée accessible.",
  "user.brain.sidebar.recentEmpty":
    "Aucune publication récente dans les Waves.",
  "user.brain.sidebar.createdLoadError":
    "Impossible de charger les Waves créées.",
  "user.brain.sidebar.recentLoadError":
    "Impossible de charger l’activité récente dans les Waves.",
  "user.brain.sidebar.loadMoreError": "Impossible de charger d’autres Waves.",
  "user.brain.sidebar.retry": "Réessayer",
  "user.brain.sidebar.retryLoadMore": "Réessayer d’en charger davantage",
  "user.brain.sidebar.loadMore": "Charger plus",
  "user.brain.sidebar.loadingMore": LOADING_LABEL,
  "user.brain.sidebar.allWavesLoaded": "Toutes les Waves sont chargées.",
  "user.brain.sidebar.more": "Plus",
  "user.brain.sidebar.showLess": "Afficher moins",
  "user.brain.sidebar.showMore": "Afficher plus",
  "user.brain.sidebar.viewMoreCreatedWaves": "Afficher plus de Waves créées",
  "user.brain.sidebar.createdModalTitle": "Waves créées par {profile}",
  "user.brain.sidebar.loadedCreatedCount.one": "{count} Wave chargée affichée",
  "user.brain.sidebar.loadedCreatedCount.other":
    "{count} Waves chargées affichées",
  "user.brain.sidebar.createdCount.one": "{count} Wave créée",
  "user.brain.sidebar.createdCount.other": "{count} Waves créées",
  "user.brain.sidebar.closeCreatedWaves": "Fermer les Waves créées",
  "linkPreview.twitter.kind.article": "Article",
  "linkPreview.twitter.kind.post": "Publication",
  "linkPreview.twitter.article.provider": "Article sur X",
  "linkPreview.twitter.article.read": "Lire l’article : {title}",
  "waves.drop.actions.copyText": "Copier le texte",
  "waves.drop.actions.copyLink": "Copier le lien",
  "waves.drop.actions.copied": "Copie !",
  "waves.drop.actions.copyFailed": "Echec de la copie",
  "waves.drop.actions.menuLabel": "Actions du drop",
  "waves.drop.actions.scrollForMore":
    "Plus d’actions, faire défiler vers le bas",
  "waves.drop.actions.scrollUp": "Faire défiler vers le haut",
  "waves.drop.actions.reactionPickerLabel": "Ajouter une réaction au drop",
  "waves.drop.actions.showMore": "Afficher plus",
  "waves.drop.actions.showLess": "Afficher moins",
  "media.video.captions": "Sous-titres",
  "media.video.download": "Telecharger le media",
  "media.video.downloading": "Telechargement du media",
  "media.saveOrShare": "Enregistrer ou partager",
  "media.saveOrShareNamed": "Enregistrer ou partager {name}",
  "media.close": "Fermer le média",
  "media.cancelDownload": "Annuler le téléchargement",
  "media.downloadComplete": "Téléchargement terminé",
  "media.downloadDone": "Terminé",
  "media.dismissDownloadComplete": "Fermer l’avis de téléchargement terminé",
  "media.downloadFile": "Télécharger le fichier",
  "media.downloadingFile": "Téléchargement du fichier",
  "media.downloadingProgress": "Téléchargement {percentage} %",
  "media.openInNewTab": "Ouvrir dans un nouvel onglet",
  "nextgen.token.resolutionLoading": "{resolution} Chargement…",
  "nextgen.token.resolutionComingSoon": "{resolution} Bientôt disponible",
  "nextgen.token.comingSoon": "Bientôt disponible",
  "nextgen.token.openResolutionInNewTab":
    "Ouvrir l’image {resolution} dans un nouvel onglet",
  "waves.voteInsights.downloadError": "Impossible de télécharger les votants.",
  "waves.voteInsights.downloadErrorDescription": "Veuillez réessayer.",
  "media.download": "Télécharger",
  "media.downloading": "Téléchargement en cours",
  "media.saveOrShareMedia": "Enregistrer ou partager le média",
  "media.saveToPhotos": "Enregistrer dans Photos",
  "media.savedToPhotos": "Enregistré dans Photos.",
  "media.photosAccessDenied":
    "Autorisez l’accès à Photos dans les réglages iOS pour enregistrer ce fichier.",
  "media.photosSaveFailed":
    "Impossible d’enregistrer ce fichier dans Photos. Réessayez ou choisissez « Enregistrer dans Fichiers ».",
  "media.photosDismiss": "OK",
  "saveToDevice.share": "Partager",
  "saveToDevice.shareNamed": "Partager {name}",
  "saveToDevice.shareMedia": "Partager le média",
  "saveToDevice.downloadNamed": "Télécharger {name}",
  "saveToDevice.savedToGallery": "Enregistré dans votre galerie.",
  "saveToDevice.savedToDownloads":
    "Enregistré dans le dossier Téléchargements.",
  "saveToDevice.failed":
    "Impossible d’enregistrer sur votre téléphone. Réessayez ou utilisez Partager.",
  "saveToDevice.denied":
    "Impossible d’enregistrer sans accès au stockage. Autorisez-le dans les réglages de votre téléphone, puis réessayez.",
  "saveToDevice.sharePage": "Partager la page",
  "saveToDevice.shareAllPages": "Partager toutes les pages",
  "saveToDevice.shareResolution": "Partager l’image {resolution}",
  "saveToDevice.shareTokenImage": "Partager l’image du jeton",
  "saveToDevice.shareTokenImageOptions":
    "Options de partage de l’image du jeton",
  "saveToDevice.shareAllVoters": "Partager tous les votants en CSV",
  "leaderboard.downloadPage": "Télécharger la page",
  "leaderboard.downloadAllPages": "Télécharger toutes les pages",
  "nextgen.token.downloadResolution": "Télécharger l'image {resolution}",
  "nextgen.token.downloadImage": "Télécharger l'image du jeton",
  "nextgen.token.downloadImageOptions":
    "Options de téléchargement de l'image du jeton",
  "nextgen.token.saveOrShareOptions": "Options d'enregistrement ou de partage",
  "leaderboard.saveOrSharePage": "Enregistrer ou partager la page",
  "leaderboard.saveOrShareAllPages": "Enregistrer ou partager toutes les pages",
  "nextgen.token.saveOrShareResolution":
    "Enregistrer ou partager l'image {resolution}",
  "waves.voteInsights.saveOrShareAllVoters":
    "Enregistrer ou partager tous les votants en CSV",
  "media.video.exitFullscreen": "Quitter le plein ecran",
  "media.video.fullscreen": "Plein ecran",
  "media.video.mute": "Couper le son de la video",
  "media.video.pause": "Mettre la video en pause",
  "media.video.play": "Lire la video",
  "media.video.player": "Lecteur video",
  "media.video.playPreview": "Lire l'apercu video",
  "media.video.position": "{current} sur {duration}",
  "media.video.seek": "Modifier la position de la video",
  "media.video.unmute": "Activer le son de la video",
  "media.video.unsupported":
    "Votre navigateur ne prend pas en charge la balise video.",
  "attachment.safety.ariaLabel": "Pièce jointe analysée et validée",
  "attachment.safety.badge": "Analysé et validé",
  "attachment.safety.heading": "Sécurité de la pièce jointe",
  "attachment.safety.hideDetails": "Masquer les détails de sécurité",
  "attachment.safety.sha256": "SHA-256",
  "attachment.safety.size": "Taille {size}",
  "attachment.safety.viewDetails": "Voir les détails de sécurité",
  "linkPreview.collection.maximumEdition": "Édition maximale",
  "linkPreview.collection.minted": "Mintés",
  "linkPreview.collection.mintingLive": "Mint en cours",
  "linkPreview.file.externalSource": "Source externe",
  "linkPreview.file.fact.mime": "MIME",
  "linkPreview.file.fact.size": "Taille",
  "linkPreview.file.kind.archive": "Archive",
  "linkPreview.file.kind.audio": "Audio",
  "linkPreview.file.kind.binary": "Binaire",
  "linkPreview.file.kind.code": "Code",
  "linkPreview.file.kind.csv": "CSV",
  "linkPreview.file.kind.document": "Document",
  "linkPreview.file.kind.image": "Image",
  "linkPreview.file.kind.pdf": "PDF",
  "linkPreview.file.kind.presentation": "Présentation",
  "linkPreview.file.kind.spreadsheet": "Feuille de calcul",
  "linkPreview.file.kind.text": "Texte",
  "linkPreview.file.kind.unknown": "Fichier",
  "linkPreview.file.kind.video": "Vidéo",
  "linkPreview.file.openSource": "Ouvrir la source",
  "linkPreview.file.size.unit.B": "o",
  "linkPreview.file.size.unit.GB": "Go",
  "linkPreview.file.size.unit.KB": "Ko",
  "linkPreview.file.size.unit.MB": "Mo",
  "linkPreview.file.size.value": "{value} {unit}",
  "linkPreview.github.fact.mime": "MIME",
  "linkPreview.github.fact.type": "Type",
  "linkPreview.github.fileKind": "Fichier {kind}",
  "linkPreview.etherscan.provider": "Etherscan",
  "linkPreview.etherscan.previewLabel": "Aperçu Etherscan {kind} sur {network}",
  "linkPreview.etherscan.open": "Ouvrir sur Etherscan",
  "linkPreview.etherscan.copy": "Copier {kind}",
  "linkPreview.etherscan.copied": "{kind} copié",
  "linkPreview.etherscan.copyFailed": "Impossible de copier {kind}",
  "linkPreview.etherscan.retry": "Réessayer",
  "linkPreview.etherscan.loading": "Chargement de l’aperçu Etherscan",
  "linkPreview.etherscan.partial":
    "Certaines données en direct sont indisponibles",
  "linkPreview.etherscan.liveUnavailable": "Données en direct indisponibles",
  "linkPreview.etherscan.legacy":
    "Réseau historique — les données en direct ne sont pas disponibles pour cet explorateur archivé.",
  "linkPreview.etherscan.status.success": "Réussie",
  "linkPreview.etherscan.status.pending": "En attente",
  "linkPreview.etherscan.status.reverted": "Annulée",
  "linkPreview.etherscan.status.finalized": "Finalisé",
  "linkPreview.etherscan.status.proposed": "Proposé",
  "linkPreview.etherscan.status.future": "Bloc futur",
  "linkPreview.etherscan.status.unknown": "Statut indisponible",
  "linkPreview.etherscan.action.nativeTransfer": "{value} ETH envoyés",
  "linkPreview.etherscan.action.tokenTransfer": "Transfert de jeton",
  "linkPreview.etherscan.action.contractCreation": "Contrat créé",
  "linkPreview.etherscan.action.contractInteraction":
    "Interaction avec un contrat",
  "linkPreview.etherscan.action.transaction": "Transaction Ethereum",
  "linkPreview.etherscan.action.compound":
    "Compound {action} : {amount} {token}",
  "linkPreview.etherscan.description.tool":
    "Lien en lecture seule vers un outil Etherscan. 6529 n’envoie pas son formulaire.",
  "linkPreview.etherscan.description.unknown":
    "Une page Etherscan. Ouvrez-la pour consulter la route complète.",
  "profileCms.block.audioUnavailable": "Audio indisponible",
  "profileCms.block.collectionFallback": "Collection",
  "profileCms.block.galleryUnavailable": "Galerie indisponible",
  "profileCms.block.imageUnavailable": "Image indisponible",
  "profileCms.block.linkUnavailable": "Lien indisponible",
  "profileCms.block.nftReferenceUnavailable": "Référence NFT indisponible",
  "profileCms.block.openLink": "Ouvrir le lien",
  "profileCms.block.transactionFallback": "Transaction",
  "profileCms.block.unsupported": "Bloc non supporté",
  "profileCms.block.videoUnavailable": "Vidéo indisponible",
  "profileCms.builder.agent.error.baseHashMismatch":
    "Le hash du paquet cible du correctif ne correspond pas au brouillon actuel.",
  "profileCms.builder.agent.error.baseHashMissing":
    "Le hash du paquet cible du correctif est requis.",
  "profileCms.builder.agent.error.baseVersionMismatch":
    "La version de base cible du correctif est obsolète pour le brouillon actuel.",
  "profileCms.builder.agent.error.blockDuplicateId":
    "L'id de bloc {id} existe déjà dans ce brouillon.",
  "profileCms.builder.agent.error.blockFieldUnsupported":
    "Le champ de bloc {field} ne peut pas être modifié par les correctifs d'agent.",
  "profileCms.builder.agent.error.blockStructuralMix":
    "Les opérations de bloc structurelles ne peuvent pas être combinées avec d'autres mutations de bloc dans un seul correctif.",
  "profileCms.builder.agent.error.codeLabel": "Code : {code}",
  "profileCms.builder.agent.error.jsonInvalid":
    "Impossible d'analyser le JSON du correctif.",
  "profileCms.builder.agent.error.metadataFieldUnsupported":
    "Le champ de métadonnées {field} ne peut pas être modifié par les correctifs d'agent.",
  "profileCms.builder.agent.error.navigationMissing":
    "Le brouillon du constructeur ne contient pas d'élément de navigation modifiable.",
  "profileCms.builder.agent.error.operationUnsupported":
    "L'examen du constructeur ne supporte pas {op}.",
  "profileCms.builder.agent.error.pageMissing":
    "Le brouillon du constructeur ne contient pas de page d'accueil modifiable.",
  "profileCms.builder.agent.error.pathUnsupported":
    "L'examen du constructeur ne peut pas appliquer le chemin {path}.",
  "profileCms.builder.agent.error.schemaInvalid":
    "Le JSON du correctif ne correspond pas au schéma du correctif d'agent.",
  "profileCms.builder.agent.error.targetDraftMismatch":
    "L'id de brouillon cible du correctif ne correspond pas au brouillon actuel.",
  "profileCms.builder.agent.error.validationRejected":
    "La validation locale du paquet a rejeté cette modification ({code}).",
  "profileCms.builder.agent.error.valueInvalid":
    "La valeur du correctif n'est pas valide pour cette opération.",
  "profileCms.builder.agent.packet.authorCopy": "Copie de l'auteur",
  "profileCms.builder.agent.packet.derivedMetadata": "Métadonnées dérivées",
  "profileCms.builder.agent.packet.facts": "Faits",
  "profileCms.builder.agent.packet.label.assets": "Actifs",
  "profileCms.builder.agent.packet.label.baseVersion": "Version de base",
  "profileCms.builder.agent.packet.label.blocks": "Blocs",
  "profileCms.builder.agent.packet.label.canonical": "Canonique",
  "profileCms.builder.agent.packet.label.draft": "Brouillon",
  "profileCms.builder.agent.packet.label.issues": "Problèmes",
  "profileCms.builder.agent.packet.label.navigation": "Navigation",
  "profileCms.builder.agent.packet.label.package": "Paquet",
  "profileCms.builder.agent.packet.label.packageHash": "Hash du paquet",
  "profileCms.builder.agent.packet.label.page": "Page",
  "profileCms.builder.agent.packet.label.payloadHash":
    "Hash de la charge utile",
  "profileCms.builder.agent.packet.label.profile": "Profil",
  "profileCms.builder.agent.packet.label.route": "Itinéraire",
  "profileCms.builder.agent.packet.label.site": "Site",
  "profileCms.builder.agent.packet.label.status": "Statut",
  "profileCms.builder.agent.packet.label.writable": "Modifiable",
  "profileCms.builder.agent.packet.safety": "Règles source",
  "profileCms.builder.agent.packet.validation": "Diagnostics de validation",
  "profileCms.builder.agent.packet.value.no": "Non",
  "profileCms.builder.agent.packet.value.yes": "Oui",
  "profileCms.builder.agent.patch.accepted":
    "Le correctif est validé par rapport au brouillon actuel.",
  "profileCms.builder.agent.patch.applied":
    "Correctif appliqué à ce brouillon.",
  "profileCms.builder.agent.patch.apply": "Appliquer au brouillon",
  "profileCms.builder.agent.patch.description":
    "Collez ou téléchargez un correctif d'agent, examinez le diff, puis appliquez-le à ce brouillon.",
  "profileCms.builder.agent.patch.diff": "Diff proposé",
  "profileCms.builder.agent.patch.fileTooLarge":
    "Le fichier de correctif est trop volumineux. Collez un correctif JSON plus petit.",
  "profileCms.builder.agent.patch.label": "JSON du correctif d'agent",
  "profileCms.builder.agent.patch.rejected":
    "Le correctif a été rejeté avant de pouvoir modifier le brouillon.",
  "profileCms.builder.agent.patch.review": "Examiner le correctif",
  "profileCms.builder.agent.patch.title": "Examen du correctif",
  "profileCms.builder.agent.patch.upload": "Télécharger le correctif",
  "profileCms.builder.agent.source.description":
    "Exporter le contexte du brouillon pour les outils locaux et examiner les limites du paquet.",
  "profileCms.builder.agent.source.title": "Paquet source",
  "profileCms.builder.api.disabled":
    "Les écritures de l'API du constructeur ne sont pas activées dans cet environnement frontend.",
  "profileCms.builder.api.draftSaved": "Brouillon enregistré.",
  "profileCms.builder.api.failed":
    "L'action de l'API du constructeur a échoué.",
  "profileCms.builder.api.missingDraftId":
    "Enregistrez un brouillon avant de demander une publication.",
  "profileCms.builder.api.missingProfileId":
    "Cet itinéraire n'a pas pu résoudre l'id du profil pour l'API du constructeur.",
  "profileCms.builder.api.profileNotAuthorized":
    "Connectez-vous à ce profil avant d'utiliser les actions du constructeur du serveur.",
  "profileCms.builder.api.publishRequiresSignedStorage":
    "La publication nécessite le flux de stockage décentralisé signé et n'est pas activée dans ce MVP.",
  "profileCms.builder.api.serverValidationCompleted":
    "Validation du serveur terminée.",
  "profileCms.builder.block.body": "Corps",
  "profileCms.builder.block.buttonLabel": "Libellé du bouton",
  "profileCms.builder.block.buttonLink": "Lien bouton",
  "profileCms.builder.block.buttonUrl": "URL du bouton",
  "profileCms.builder.block.callout": "Encadré",
  "profileCms.builder.block.calloutTitle": "Titre de l'encadré",
  "profileCms.builder.block.caption": "Légende",
  "profileCms.builder.block.citation": "Attribution",
  "profileCms.builder.block.heading": "Titre",
  "profileCms.builder.block.headingText": "Texte du titre",
  "profileCms.builder.block.image": "Image",
  "profileCms.builder.block.imageAlt": "Texte alternatif de l'image",
  "profileCms.builder.block.imageUri": "URI de l'image",
  "profileCms.builder.block.quote": "Citation",
  "profileCms.builder.block.quoteText": "Texte de la citation",
  "profileCms.builder.block.remove": "Supprimer",
  "profileCms.builder.block.richText": "Texte enrichi",
  "profileCms.builder.block.roomImageUri": "URI de l'œuvre de la salle",
  "profileCms.builder.block.roomStyle": "Style de la salle",
  "profileCms.builder.block.roomStyle.darkRoom": "Salle sombre",
  "profileCms.builder.block.roomStyle.salon": "Salon",
  "profileCms.builder.block.roomStyle.wall": "Mur simple",
  "profileCms.builder.block.roomStyle.whiteCube": "Cube blanc",
  "profileCms.builder.block.roomTitle": "Titre de l'œuvre de la salle",
  "profileCms.builder.block.roomViewer": "Salle 3D",
  "profileCms.builder.block.tone": "Ton",
  "profileCms.builder.blocks.title": "Blocs",
  "profileCms.builder.cta.publish": "Publier",
  "profileCms.builder.cta.saveDraft": "Enregistrer le brouillon",
  "profileCms.builder.cta.serverValidate": "Validation du serveur",
  "profileCms.builder.field.navigationLabel": "Libellé de navigation primaire",
  "profileCms.builder.field.pageDescription": "Description de la page",
  "profileCms.builder.field.pageTitle": "Titre de la page",
  "profileCms.builder.field.siteDescription": "Description du site",
  "profileCms.builder.field.siteTitle": "Titre du site",
  "profileCms.builder.field.socialImageAsset": "Id de l'image sociale",
  "profileCms.builder.field.themeAccent": "Accent de thème",
  "profileCms.builder.gallery.assets.empty": "Aucune œuvre n'a été trouvée.",
  "profileCms.builder.gallery.assets.feature": "Œuvre en vedette",
  "profileCms.builder.gallery.assets.hide": "Masquer",
  "profileCms.builder.gallery.assets.mediaPartial": "Médias en attente",
  "profileCms.builder.gallery.assets.mediaReady": "Média prêt",
  "profileCms.builder.gallery.assets.moveDown": "Déplacer vers le bas",
  "profileCms.builder.gallery.assets.moveUp": "Déplacer vers le haut",
  "profileCms.builder.gallery.assets.owner": "Propriétaire : {owner}",
  "profileCms.builder.gallery.assets.title": "Œuvres",
  "profileCms.builder.gallery.assets.unfeature": "Retirer de la vedette",
  "profileCms.builder.gallery.assets.unhide": "Afficher",
  "profileCms.builder.gallery.collections.count": "{count} œuvres visibles",
  "profileCms.builder.gallery.collections.feature": "Collection en vedette",
  "profileCms.builder.gallery.collections.title": "Collections en vedette",
  "profileCms.builder.gallery.collections.unfeature": "Retirer de la vedette",
  "profileCms.builder.gallery.review.description":
    "Examinez la copie d'écran du portefeuille gelé avant d'enregistrer le paquet de galerie généré.",
  "profileCms.builder.gallery.review.empty":
    "Demandez une copie d'écran de portefeuille pour examiner les actifs, les collections, l'état des médias et l'aperçu généré.",
  "profileCms.builder.gallery.review.title": "Examen de la copie d'écran",
  "profileCms.builder.gallery.settings": "Paramètres de la galerie",
  "profileCms.builder.gallery.snapshot.api": "Copie d'écran du serveur",
  "profileCms.builder.gallery.snapshot.signInRequired":
    "Connectez-vous pour demander un instantané de portefeuille.",
  "profileCms.builder.gallery.snapshot.sessionExpired":
    "Votre session n’a pas pu être vérifiée. Reconnectez-vous pour demander un instantané de portefeuille.",
  "profileCms.builder.gallery.snapshot.failed":
    "Impossible de créer la copie d'écran de la galerie.",
  "profileCms.builder.gallery.snapshot.fixture":
    "Capture d'écran du dispositif",
  "profileCms.builder.gallery.snapshot.loading": "Demande en cours...",
  "profileCms.builder.gallery.snapshot.loadingDetail":
    "Collecte des avoirs et des candidats médias pour examen.",
  "profileCms.builder.gallery.snapshot.request": "Demander une copie d'écran",
  "profileCms.builder.gallery.snapshot.warning.fixtureBackendDisabled":
    "Copie d'écran du dispositif utilisée jusqu'à ce que le point de terminaison de copie d'écran du serveur de galerie soit activé.",
  "profileCms.builder.gallery.snapshot.warning.partialMedia":
    "Certains médias peuvent être en attente ou indisponibles dans la copie d'écran examinée.",
  "profileCms.builder.gallery.summary.hidden": "Œuvres cachées",
  "profileCms.builder.gallery.summary.partial": "Médias partiels",
  "profileCms.builder.gallery.summary.visible": "Œuvres visibles",
  "profileCms.builder.gallery.summary.wallets": "Portefeuilles",
  "profileCms.builder.gallery.wallets.emptyError":
    "Entrez au moins une adresse ETH ou un nom ENS.",
  "profileCms.builder.gallery.wallets.help":
    "Collez une ou plusieurs adresses ETH ou noms ENS, séparés par des virgules, des espaces ou des sauts de ligne.",
  "profileCms.builder.gallery.wallets.invalidError":
    "Ces entrées de portefeuille nécessitent une attention : {entries}",
  "profileCms.builder.gallery.wallets.label": "Portefeuilles ou noms ENS",
  "profileCms.builder.gallery.wallets.title": "Sources de portefeuille",
  "profileCms.builder.json.downloadPackage": "Télécharger le JSON du paquet",
  "profileCms.builder.json.downloadSchemaBundle": "Télécharger les schémas",
  "profileCms.builder.json.downloadSourcePacket":
    "Télécharger le paquet source",
  "profileCms.builder.json.import": "Importer JSON",
  "profileCms.builder.json.importFailed":
    "Impossible d'importer le JSON du paquet.",
  "profileCms.builder.json.label": "Candidat au paquet",
  "profileCms.builder.json.title": "JSON du paquet",
  "profileCms.builder.pageDescription":
    "Construire et prévisualiser un paquet de site CMS natif du profil.",
  "profileCms.builder.pageSettings": "Paramètres de la page d'accueil",
  "profileCms.builder.pageTitle": "Générateur de CMS de profil",
  "profileCms.builder.publishState.draftId": "Id du brouillon",
  "profileCms.builder.publishState.noDraft": "Aucun brouillon enregistré",
  "profileCms.builder.publishState.packageHash": "Hash du paquet",
  "profileCms.builder.publishState.payloadHash": "Hash de la charge utile",
  "profileCms.builder.publishState.pending":
    "Enregistrez un brouillon pour conserver une version modifiable. Publiez lorsque vous êtes prêt à rendre ce site public.",
  "profileCms.builder.publishState.title":
    "État du brouillon et de la publication",
  "profileCms.builder.siteSettings": "Paramètres du site",
  "profileCms.builder.tab.agent": "Agent",
  "profileCms.builder.tab.editor": "Éditeur",
  "profileCms.builder.tab.json": "JSON",
  "profileCms.builder.tab.preview": "Aperçu",
  "profileCms.builder.templates.gallery": "Galerie",
  "profileCms.builder.templates.homepage": "Page d'accueil simple",
  "profileCms.builder.templates.room": "Salle 3D",
  "profileCms.builder.templates.status.comingSoon": "Bientôt disponible",
  "profileCms.builder.templates.title": "Modèle de site",
  "profileCms.builder.templates.walletGallery": "Galerie de portefeuille",
  "profileCms.builder.validation.focusField": "Champ de focus",
  "profileCms.builder.validation.invalid":
    "Le candidat au paquet nécessite des modifications.",
  "profileCms.builder.validation.issueDetail":
    "Examinez ce champ avant d'enregistrer ou de publier.",
  "profileCms.builder.validation.noIssues": "Aucun problème de validation.",
  "profileCms.builder.validation.severity.error": "Erreur",
  "profileCms.builder.validation.severity.warning": "Avertissement",
  "profileCms.builder.validation.title": "Validation",
  "profileCms.builder.validation.valid": "Le candidat au paquet est valide.",
  "profileCms.builder.workspaceLabel": "Espace de travail du générateur CMS",
  "profileCms.error.description":
    "Ce site web du profil n'a pas pu être rendu.",
  "profileCms.error.retry": "Réessayer",
  "profileCms.error.title": "Site web indisponible",
  "profileCms.header.openWebsite": "Ouvrir le site web {handle}",
  "profileCms.header.website": "Site web",
  "profileCms.interactive.budgetWarning":
    "Cet actif 3D dépasse le budget de performance déclaré, le chargement peut être lent.",
  "profileCms.interactive.canvasLabel": "Aperçu interactif 3D",
  "profileCms.interactive.deepZoom.description":
    "Ce rendu V1 garde le zoom profond statique jusqu'à ce que la visionneuse interactive soit activée.",
  "profileCms.interactive.deepZoom.title": "Aperçu du zoom profond",
  "profileCms.interactive.embed.description":
    "Cet intégré n'est pas marqué pour un rendu en bac à sable.",
  "profileCms.interactive.embed.iframeTitle":
    "Média du site web du profil intégré",
  "profileCms.interactive.embed.title": "Aperçu du média intégré",
  "profileCms.interactive.enterRoom": "Entrer dans la salle",
  "profileCms.interactive.exitFullscreen": "Quitter le plein écran",
  "profileCms.interactive.fullscreen": "Plein écran",
  "profileCms.interactive.loadError":
    "L'aperçu 3D n'a pas pu être chargé. Utilisez les liens 2D ci-dessous.",
  "profileCms.interactive.loadObject": "Charger l'objet 3D",
  "profileCms.interactive.loading": "Chargement {progress}%",
  "profileCms.interactive.mobileFallback":
    "Cette vue mobile utilise l'affiche statique et les liens 2D pour une expérience plus légère et plus fiable.",
  "profileCms.interactive.object.description":
    "Chargez la visionneuse GLB ou glTF quand vous êtes prêt à inspecter le modèle.",
  "profileCms.interactive.object.title": "Aperçu de l'objet 3D",
  "profileCms.interactive.openFallback": "Ouvrir l'alternative 2D",
  "profileCms.interactive.openSourceMedia": "Ouvrir le média source",
  "profileCms.interactive.room.description":
    "Entrez une salle d'exposition simple. Chaque œuvre d'art établit toujours un lien vers sa page de détail 2D canonique.",
  "profileCms.interactive.room.title": "Aperçu de la salle",
  "profileCms.interactive.roomWorksLabel": "Œuvres de la salle",
  "profileCms.media.captionTrackLabel": "Description",
  "profileCms.media.noCaptions":
    "Aucune légende n'a été fournie pour cet élément multimédia.",
  "profileCms.nav.label": "Navigation {siteTitle}",
  "profileCms.reference.chain": "Chaîne {chainId}",
  "profileCms.reference.tokenTitle": "Jeton #{tokenId}",
  "profileCms.state.empty.description":
    "Ce site web du profil est publié, mais cette page n'est pas disponible.",
  "profileCms.state.empty.title": "Page du site web non trouvée",
  "profileCms.state.eyebrow": "Site web du profil",
  "profileCms.state.loading.title": "Chargement du site web",
  "profileCms.state.routeUnavailable.title":
    "Itinéraire du site web indisponible",
  "profileCms.walletGallery.blockNumber": "Bloc",
  "profileCms.walletGallery.capturedAt": "Capturé",
  "profileCms.walletGallery.summary.many": "{count} portefeuilles",
  "profileCms.walletGallery.summary.one": "{count} portefeuille",
  "profileCms.walletGallery.title": "Galerie de portefeuille",
  "drop.media.alt": "Media du drop",
  "drop.media.processing": "Image en cours de traitement",
  "drop.media.loading": "Chargement de l'image",
  "drop.media.unavailable": "Image indisponible",
  "drop.media.loadFailed": "Impossible de charger l'image.",
  "drop.media.videoLoadFailed": "Impossible de charger la vidéo.",
  "drop.media.retry": "Reessayer",
  "drop.media.openPreview": "Ouvrir l'apercu de l'image",
  "drop.media.openMedia": "Ouvrir le media du drop",
  "drop.media.saveDialogTitle": "Enregistrer l'image",
  "drop.media.processingFailed": "Le traitement de l'image a echoue.",
  "drop.media.processingTimedOut": "Le traitement de l'image a expire.",
  "media.interactive.frameTitle": "Média HTML interactif",
  "media.interactive.loading": "Chargement du média interactif",
  "media.interactive.fullscreen": "Plein écran",
  "quickDm.regionAriaLabel": "Messages directs rapides",
  "quickDm.openButtonAriaLabel": "Ouvrir les messages directs rapides",
  "quickDm.openButtonUnreadAriaLabel":
    "Ouvrir les messages directs rapides, {count} messages non lus",
  "quickDm.openButtonTitle": "Messages directs",
  "quickDm.placeholderTitle": "Sélectionner une conversation",
  "quickDm.placeholderBody":
    "Choisissez une conversation dans la barre latérale pour lire les messages privés et y répondre.",
  "quickDm.listTitle": "Messages",
  "quickDm.chatTitleFallback": "Messages",
  "quickDm.closeAriaLabel": "Fermer les messages directs rapides",
  "quickDm.backAriaLabel": "Retour à la liste des messages directs",
  "quickDm.openAll": "Ouvrir tous les messages",
  "quickDm.openAllAriaLabel": "Ouvrir tous les messages directs",
  "quickDm.showAll": "Tout afficher",
  "quickDm.openConversation": "Ouvrir la conversation",
  "quickDm.openConversationAriaLabel": "Ouvrir la conversation avec {name}",
  "quickDm.unreadCountAriaLabel": "{count} messages non lus",
  "quickDm.unreadPreview": "Nouveaux messages",
  "quickDm.noMessagesYet": "Aucun message pour le moment",
  "quickDm.emptyTitle": "Aucun message direct pour le moment",
  "quickDm.loadingStatus": "Chargement des messages directs",
  "quickDm.chatLoadError": "Impossible de charger cette conversation.",
  ...FR_FR_QR_SCANNER_MESSAGES,
  ...FR_FR_CAPACITOR_CONNECT_MESSAGES,
  ...FR_FR_NEW_VERSION_TOAST_MESSAGES,
  ...FR_FR_GLOBAL_ERROR_MESSAGES,
  ...FR_FR_MAPPING_TOOL_MESSAGES,
  "waves.chat.fileUploadAreaAriaLabel":
    "Zone d'envoi de fichiers du chat de wave",
  "waves.chat.guidelinesDialog.title": "Directives de la wave",
  "waves.chat.guidelinesDialog.description":
    "Consultez les directives de cette wave avant d’envoyer votre premier message.",
  "waves.chat.guidelinesDialog.guidelinesLabel": "Directives",
  "waves.chat.guidelinesDialog.actionHint":
    "Accepter envoie votre message. Refuser le conserve comme brouillon.",
  "waves.chat.guidelinesDialog.agree": "Accepter",
  "waves.chat.guidelinesDialog.decline": "Refuser",
  "waves.chat.guidelinesDialog.loadErrorTitle":
    "Impossible de charger les directives de la wave.",
  "waves.chat.guidelinesDialog.loadErrorDescription":
    "Réessayez avant d’envoyer votre message.",
  ...stormComposerFrMessages,
  "waves.loadingStatus": "Chargement des waves",
  "waves.threadLoadError": "Ce fil de discussion n’a pas pu être chargé.",
  "waves.gifPicker.open": "Ajouter un GIF",
  "waves.gifPicker.dialogTitle": "Recherche de GIF",
  "waves.gifPicker.searchPlaceholder": "Rechercher des GIF",
  "waves.gifPicker.noResults": "Aucun GIF trouvé.",
  "waves.gifPicker.poweredBy": "Propulsé par {brandName}",
  "waves.gifPicker.poweredByPrefix": "Propulsé par",
  "waves.gifPicker.status.checking": "Recherche de GIF...",
  "waves.gifPicker.status.ready": "La recherche de GIF est prete.",
  "waves.gifPicker.unavailable.title":
    "La recherche de GIF est temporairement indisponible.",
  "waves.gifPicker.unavailable.hint":
    "Vous pouvez televerser un fichier GIF a la place.",
  "common.close": "Fermer",
  "waves.create.dialog.subwaveOfTitle":
    "Créer une sous-wave de « {parentWaveName} »",
  "waves.create.overview.subwaveName": "Nom de la sous-wave",
  "waves.create.overview.subwavePicture": "Photo de profil de la sous-wave",
  "waves.create.overview.subwaveType": "Type de sous-wave",
  "waves.create.overview.type": "Type de wave",
  "waves.create.overview.subwaveTypeRequired":
    "Veuillez choisir un type de sous-wave pour continuer.",
  "waves.create.overview.typeRequired":
    "Veuillez choisir un type de wave pour continuer.",
  "waves.create.outcomes.showOutcomes": "Afficher la section Résultats du menu",
  "waves.create.outcomes.showOutcomesDescription":
    "Affiche l’onglet Résultats et les détails des récompenses sur les cartes du classement et des gagnants. Les récompenses restent applicables lorsqu’elles sont masquées.",
  "waves.create.rules.title": "Directives",
  "waves.create.rules.guidelinesFieldLabel": "Directives du chat",
  "waves.create.rules.guidelinesDescription":
    "Ces directives seront affichées aux utilisateurs lorsqu’ils enverront leur premier message dans le chat.",
  "waves.create.rules.guidelinesPlaceholder":
    "Ajoutez des directives pour le chat...",
  "waves.create.rules.acceptanceTitle": "Règles à accepter",
  "waves.create.rules.acceptanceDescription":
    "Les participants doivent accepter ces règles et les signer avec leur portefeuille avant de soumettre leur contenu.",
  "waves.create.rules.acceptancePlaceholder":
    "Saisissez les règles à accepter avant de soumettre du contenu...",
  "waves.create.rules.acceptanceHelper":
    "Laissez vide si aucune règle ne nécessite de signature.",
  "waves.create.rules.acceptanceCharacterCount": "Caractères : {count}",
  "waves.create.review.title": "Vue d’ensemble",
  "waves.create.review.description":
    "Vérifiez votre wave avant de la créer. Utilisez Précédent ou les étapes terminées pour apporter des modifications.",
  "waves.create.review.submit": "Confirmer et créer",
  "waves.create.review.uploadsPending":
    "Attendez la fin du téléversement des images.",
  "waves.create.review.setup": "Configuration",
  "waves.create.review.name": "Nom",
  "waves.create.review.parent": "Wave parente",
  "waves.create.review.picture": "Photo de profil de la wave",
  "waves.create.review.manual": "Manuel",
  "waves.create.review.outcomeType": "Type de résultat",
  "waves.create.review.reward": "Récompense",
  "waves.create.review.category": "Catégorie",
  "waves.create.review.total": "Total",
  "waves.create.review.winner": "Gagnant {position}",
  "waves.create.review.perApprovedDrop": "Par drop approuvé",
  "waves.create.review.outcome": "Résultat {number}",
  "waves.create.dialog.subwaveTitle": "Créer une sous-wave",
  "waves.create.dialog.waveTitle": "Créer une wave",
  "waves.create.dialog.discardTitle": "Abandonner vos modifications ?",
  "waves.create.dialog.discardMessage":
    "Les modifications non enregistrées seront perdues. Les brouillons déjà enregistrés seront conservés.",
  "waves.create.dialog.discardConfirm": "Abandonner les modifications",
  "waves.create.dialog.keepEditing": "Continuer à modifier",
  "waves.create.actions.cancel": "Annuler",
  "waves.create.actions.backToCriteria": "Retour aux critères",
  "waves.create.actions.complete": "Terminer",
  "waves.create.actions.next": "Suivant",
  "waves.create.actions.previous": "Précédent",
  "waves.create.actions.save": "Enregistrer",
  "waves.create.advanced.title": "Paramètres avancés",
  "waves.create.advanced.customized": "Personnalisé",
  "waves.create.advanced.needsAttention": "À vérifier",
  "waves.create.advanced.errorSummary":
    "Vérifiez les paramètres signalés avant de continuer.",
  "waves.create.overview.title": "Créer une Wave",
  "waves.create.overview.picture": "Image de la Wave",
  "waves.create.overview.advancedTitle": "Apparence et libellés",
  "waves.create.overview.displaySettings": "Paramètres d’affichage",
  "waves.create.groups.title": "Accès",
  "waves.create.groups.description":
    "Choisissez qui peut accéder à cette Wave, y participer et la gérer.",
  "waves.create.groups.viewGroupName": "Qui peut accéder à cette Wave",
  "waves.create.groups.accessHelper":
    "Par défaut, toutes les personnes ayant accès peuvent participer. Vous seul pouvez administrer la Wave.",
  "waves.create.groups.customizePermissions":
    "Personnaliser les autres autorisations",
  "waves.create.groups.adminGroupName": "Administrateurs",
  "waves.create.groups.currentGroup": "Avant modification",
  "waves.create.groups.currentGroupWithName": "Groupe actuel : {name}",
  "waves.create.groups.dialog.addTitle": "Ajouter un groupe",
  "waves.create.groups.dialog.changeTitle": "Changer de groupe",
  "waves.create.groups.dialog.addDescription":
    "Créez un groupe ou choisissez un groupe existant.",
  "waves.create.groups.dialog.changeDescription":
    "Créez un groupe ou choisissez un autre groupe existant.",
  "waves.create.groups.identities": "Identités",
  "waves.create.groups.hideCriteriaAndMembers":
    "Masquer les critères et les membres",
  "waves.create.groups.hideCriteriaAndMembersTooltip":
    "Les critères et la liste des membres sont visibles par les membres de ce groupe, mais masqués pour tous les autres.",
  "waves.create.groups.hideCriteriaAndMembersInfoLabel":
    "À propos de la visibilité des critères et des membres",
  "waves.create.groups.editAccess.title": "Modifier l’accès {groupLabel}",
  "waves.create.groups.editAccess.triggerLabel":
    "Modifier l’accès {groupLabel}",
  "waves.create.groups.editAccess.chatLabel": "Discussion",
  "waves.create.groups.editAccess.description":
    "Les critères actuels sont préremplis. L’enregistrement crée un nouveau groupe et modifie uniquement l’accès {groupLabel}.",
  "waves.create.groups.editAccess.loading": "Chargement des critères actuels…",
  "waves.create.groups.editAccess.loadErrorTitle":
    "Impossible de charger les critères actuels.",
  "waves.create.groups.editAccess.loadErrorDescription":
    "Aucune modification n’a été effectuée. Réessayez de charger le groupe.",
  "waves.create.groups.editAccess.retry": "Réessayer",
  "waves.create.groups.editAccess.makePublic": "Rendre la wave publique",
  "waves.create.groups.editAccess.makePublicDescription":
    "Supprimez la restriction de visibilité afin que tout le monde puisse accéder à cette wave.",
  "waves.create.groups.editAccess.useVisibility":
    "Utiliser les critères de visibilité",
  "waves.create.groups.editAccess.useVisibilityDescription":
    "Appliquez à l’accès {groupLabel} les mêmes critères que pour la visibilité.",
  "waves.create.groups.editAccess.useVisibilityPublicDescription":
    "La visibilité est publique. Rendez également l’accès {groupLabel} public.",
  "waves.create.groups.editAccess.makePublicConfirmTitle":
    "Rendre la wave publique ?",
  "waves.create.groups.editAccess.makePublicConfirmMessage":
    "Tout le monde pourra trouver et voir cette wave. Seul l’accès de visibilité sera modifié.",
  "waves.create.groups.editAccess.useVisibilityConfirmTitle":
    "Utiliser les critères de visibilité ?",
  "waves.create.groups.editAccess.useVisibilityConfirmMessage":
    "L’accès {groupLabel} utilisera le même groupe que la visibilité. Seul ce paramètre d’accès sera modifié.",
  "waves.create.groups.editAccess.useVisibilityPublicConfirmMessage":
    "La visibilité est publique ; l’accès {groupLabel} deviendra donc public lui aussi. Seul ce paramètre d’accès sera modifié.",
  "waves.create.groups.editAccess.confirmMakePublic": "Rendre publique",
  "waves.create.groups.editAccess.confirmUseVisibility":
    "Utiliser les critères de visibilité",
  "waves.create.groups.actions.editCriteria": "Modifier les critères",
  "waves.create.groups.actions.edit": "Modifier",
  "waves.create.groups.actions.matchWaveAccess":
    "Aligner sur l’accès à la wave",
  "waves.create.groups.draft.saveChanges": "Enregistrer les modifications",
  "waves.create.groups.draft.afterEditing": "Après modification",
  "waves.create.groups.rules.configured": "Configuré",
  "waves.create.groups.inlineIdentities.modeLabel": "Traitement des identités",
  "waves.create.groups.inlineIdentities.included.label": "Incluses",
  "waves.create.groups.inlineIdentities.included.searchLabel":
    "Rechercher une identité à inclure",
  "waves.create.groups.inlineIdentities.included.searchPlaceholder":
    "Rechercher des identités à inclure...",
  "waves.create.groups.inlineIdentities.included.emptyHelper":
    "Aucune identité n’est explicitement incluse.",
  "waves.create.groups.inlineIdentities.excluded.label": "Exclues",
  "waves.create.groups.inlineIdentities.excluded.searchLabel":
    "Rechercher une identité à exclure",
  "waves.create.groups.inlineIdentities.excluded.searchPlaceholder":
    "Rechercher des identités à exclure...",
  "waves.create.groups.inlineIdentities.excluded.emptyHelper":
    "Aucune identité n’est explicitement exclue.",
  "waves.create.groups.inlineIdentities.includeMe": "M’inclure",
  "waves.create.groups.inlineIdentities.sources.emma.title": "EMMA",
  "waves.create.groups.inlineIdentities.sources.emma.description":
    "Ajoutez tous les portefeuilles d’une de vos allowlists EMMA.",
  "waves.create.groups.inlineIdentities.sources.emma.searchLabel":
    "Rechercher des allowlists",
  "waves.create.groups.inlineIdentities.sources.emma.searchLoading":
    "Chargement des allowlists...",
  "waves.create.groups.inlineIdentities.sources.emma.searchEmpty":
    "Aucune allowlist trouvée",
  "waves.create.groups.inlineIdentities.sources.emma.empty":
    "Aucune allowlist ajoutée.",
  "waves.create.groups.inlineIdentities.sources.emma.loading":
    "Ajout des identités de l’allowlist...",
  "waves.create.groups.inlineIdentities.sources.emma.load":
    "Charger l’allowlist",
  "waves.create.groups.inlineIdentities.sources.emma.error":
    "Impossible de charger cette allowlist. Réessayez.",
  "waves.create.groups.inlineIdentities.sources.emma.authenticationRequired":
    "Connectez votre portefeuille pour charger cette allowlist.",
  "waves.create.groups.inlineIdentities.sources.emma.remove":
    "Supprimer l’allowlist EMMA",
  "waves.create.groups.inlineIdentities.sources.csv.title": "Fichier CSV",
  "waves.create.groups.inlineIdentities.sources.csv.description":
    "Importez des portefeuilles Ethereum depuis un fichier CSV.",
  "waves.create.groups.inlineIdentities.sources.csv.dropLabel":
    "Déposez un fichier CSV ici ou choisissez un fichier",
  "waves.create.groups.inlineIdentities.sources.csv.includeInputLabel":
    "Choisir un fichier CSV d’identités à inclure",
  "waves.create.groups.inlineIdentities.sources.csv.excludeInputLabel":
    "Choisir un fichier CSV d’identités à exclure",
  "waves.create.groups.inlineIdentities.sources.csv.invalidFile":
    "Choisissez un fichier CSV.",
  "waves.create.groups.inlineIdentities.sources.csv.readError":
    "Impossible de lire ce fichier. Essayez un autre fichier CSV.",
  "waves.create.groups.inlineIdentities.sources.csv.noWallets":
    "Aucune adresse de portefeuille Ethereum valide n’a été trouvée.",
  "waves.create.groups.inlineIdentities.sources.csv.empty":
    "Aucun fichier CSV ajouté.",
  "waves.create.groups.inlineIdentities.sources.csv.remove":
    "Supprimer le fichier CSV",
  "waves.create.groups.inlineIdentities.sources.count.one":
    "{count} identité ajoutée",
  "waves.create.groups.inlineIdentities.sources.count.other":
    "{count} identités ajoutées",
  "waves.create.groups.inlineIdentities.sources.total.included.one":
    "{count} identité unique incluse",
  "waves.create.groups.inlineIdentities.sources.total.included.other":
    "{count} identités uniques incluses",
  "waves.create.groups.inlineIdentities.sources.total.excluded.one":
    "{count} identité unique exclue",
  "waves.create.groups.inlineIdentities.sources.total.excluded.other":
    "{count} identités uniques exclues",
  "waves.create.groups.inlineIdentities.sources.includeLimit":
    "Un groupe peut inclure au maximum {limit} identités.",
  "waves.create.groups.inlineIdentities.sources.excludeLimit":
    "Un groupe peut exclure au maximum {limit} identités.",
  "waves.create.groups.inlineIdentities.sources.retry": "Réessayer",
  "waves.create.groups.members.currentCount.one": "{count} utilisateur",
  "waves.create.groups.members.currentCount.other": "{count} utilisateurs",
  "waves.create.groups.members.countLoading":
    "Vérification de l’audience actuelle…",
  "waves.create.groups.members.countUnavailable":
    "Audience actuelle indisponible",
  "waves.create.groups.members.view": "Voir les membres",
  "waves.create.groups.members.previewDraft": "Prévisualiser les résultats",
  "waves.create.groups.members.dynamicDescription":
    "Cet aperçu en direct repose sur les données actuelles de profil, de réputation et de propriété. L’appartenance peut évoluer.",
  "waves.create.groups.members.criteriaSummary":
    "Pourquoi ces identités sont éligibles",
  "waves.create.groups.members.criteriaUnavailable":
    "Les critères du groupe ne sont pas disponibles, mais vous pouvez toujours consulter les membres actuels ci-dessous.",
  "waves.create.groups.members.searchLabel": "Rechercher une identité",
  "waves.create.groups.members.searchPlaceholder":
    "Rechercher par pseudo ou portefeuille",
  "waves.create.groups.members.clearSearch": "Effacer la recherche d’identité",
  "waves.create.groups.members.loadingStatus": "Chargement des membres actuels",
  "waves.create.groups.members.empty":
    "Aucune identité ne correspond actuellement à ce groupe.",
  "waves.create.groups.members.searchEmpty": "Aucune identité trouvée.",
  "waves.create.groups.members.errorTitle":
    "Impossible de charger les membres actuels.",
  "waves.create.groups.members.errorDescription":
    "Vérifiez votre connexion et réessayez.",
  "waves.create.groups.members.retry": "Réessayer",
  "waves.create.groups.members.listLabel": "Membres actuels du groupe",
  "waves.create.groups.members.openProfile":
    "Ouvrir le profil de {identity} dans un nouvel onglet",
  "waves.create.groups.members.criteria.metric.tdh": "TDH",
  "waves.create.groups.members.criteria.metric.xtdh": "xTDH",
  "waves.create.groups.members.criteria.metric.tdhAndXtdh": "TDH + xTDH",
  "waves.create.groups.members.criteria.metric.rep": "REP",
  "waves.create.groups.members.criteria.metric.nic": "NIC",
  "waves.create.groups.members.criteria.metric.level": "Niveau",
  "waves.create.groups.members.criteria.range.atMost": "{metric} au plus {max}",
  "waves.create.groups.members.criteria.range.atLeast":
    "{metric} au moins {min}",
  "waves.create.groups.members.criteria.range.between":
    "{metric} entre {min} et {max}",
  "waves.create.groups.members.criteria.identityRange.atMost":
    "{metric} {direction} {identity} au plus {max}",
  "waves.create.groups.members.criteria.identityRange.atLeast":
    "{metric} {direction} {identity} au moins {min}",
  "waves.create.groups.members.criteria.identityRange.between":
    "{metric} {direction} {identity} entre {min} et {max}",
  "waves.create.groups.members.criteria.identity":
    "{metric} {direction} {identity}",
  "waves.create.groups.members.criteria.categoryRange.atMost":
    "{metric} dans {category} au plus {max}",
  "waves.create.groups.members.criteria.categoryRange.atLeast":
    "{metric} dans {category} au moins {min}",
  "waves.create.groups.members.criteria.categoryRange.between":
    "{metric} dans {category} entre {min} et {max}",
  "waves.create.groups.members.criteria.category": "{metric} dans {category}",
  "waves.create.groups.members.criteria.categoryIdentityRange.atMost":
    "{metric} dans {category} {direction} {identity} au plus {max}",
  "waves.create.groups.members.criteria.categoryIdentityRange.atLeast":
    "{metric} dans {category} {direction} {identity} au moins {min}",
  "waves.create.groups.members.criteria.categoryIdentityRange.between":
    "{metric} dans {category} {direction} {identity} entre {min} et {max}",
  "waves.create.groups.members.criteria.categoryIdentity":
    "{metric} dans {category} {direction} {identity}",
  "waves.create.groups.members.criteria.from": "de",
  "waves.create.groups.members.criteria.to": "à",
  "waves.create.groups.members.criteria.included.one":
    "{count} utilisateur explicitement inclus",
  "waves.create.groups.members.criteria.included.other":
    "{count} utilisateurs explicitement inclus",
  "waves.create.groups.members.criteria.excluded.one":
    "{count} utilisateur explicitement exclu",
  "waves.create.groups.members.criteria.excluded.other":
    "{count} utilisateurs explicitement exclus",
  "waves.create.groups.members.criteria.grant": "Subvention xTDH {grantId}",
  "waves.create.groups.members.criteria.grant.collection":
    "Subvention xTDH pour {collectionName}",
  "waves.create.groups.members.criteria.grant.selected":
    "Subvention xTDH sélectionnée",
  "waves.create.groups.xtdhGrant.change": "Changer de subvention",
  "waves.create.groups.xtdhGrant.cancelChange": "Annuler la modification",
  "waves.create.groups.xtdhGrant.remove": "Supprimer la subvention",
  "waves.create.groups.validation.checking": "Vérification des accès…",
  "waves.create.groups.validation.unavailableTitle":
    "Impossible de vérifier les accès.",
  "waves.create.groups.validation.unavailable":
    "Les accès aux groupes n’ont pas pu être vérifiés. Réessayez avant de continuer.",
  "waves.create.groups.validation.outsideView":
    "Le groupe « {groupName} » comprend des personnes absentes de « {viewGroupName} ».",
  "waves.create.groups.validation.invalidTitle":
    "Certains groupes d’accès doivent être corrigés.",
  "waves.create.groups.validation.invalidDescription":
    "Chaque membre des groupes de soumission, vote, chat et administration doit aussi appartenir au groupe de visibilité.",
  "waves.create.dates.title": "Calendrier",
  "waves.create.dates.description":
    "Vérifiez le début de la Wave, du vote et des annonces des gagnants.",
  "waves.create.dates.approve.noEndSummary":
    "Débute le {start}. Aucune date de fin.",
  "waves.create.dates.approve.endSummary":
    "Débute le {start}. Se termine le {end}.",
  "waves.create.dates.approve.endInfoLabel": "À propos de la fin de la Wave",
  "waves.create.dates.approve.advancedSummary": "Fin de la Wave",
  "waves.create.dates.rank.ongoingSummary":
    "Les soumissions débutent le {submission}. Le vote débute le {voting}. Le classement reste ouvert.",
  "waves.create.dates.rank.scheduledSummary":
    "Les soumissions débutent le {submission}. Le vote débute le {voting}. Premiers gagnants : {announcement}.",
  "waves.create.dates.rank.advancedSummary": "Calendrier des gagnants",
  "waves.create.drops.requirementsTitle": "Exigences de soumission",
  "waves.create.rules.advancedSummary": "Directives de la Wave et acceptation",
  "waves.create.rules.chatAdvancedSummary": "Directives de la Wave",
  "waves.create.rules.guidelinesSettingsLabel": "Directives",
  "waves.create.rules.guidelinesSettingsEditLabel": "Modifier les directives",
  "waves.create.rules.guidelinesSettingsAdded": "Ajoutées",
  "waves.create.rules.guidelinesSettingsNone": "Aucune",
  "waves.create.rules.guidelinesAuthError":
    "Impossible de vous authentifier. Reconnectez votre portefeuille et réessayez.",
  "waves.create.rules.guidelinesSaveError":
    "Impossible d’enregistrer ces directives. Réessayez.",
  "waves.create.rules.guidelinesSaveErrorTitle":
    "Impossible d’enregistrer ces directives.",
  "waves.create.rules.guidelinesSaveErrorDescription": "Réessayez.",
  "waves.create.voting.rankAdvancedSummary": "Limites et comportement du vote",
  "waves.create.voting.approveAdvancedSummary":
    "Limites, comportement et calendrier du vote",
  "waves.create.outcomes.rankAdvancedSummary": "Visibilité des résultats",
  "waves.create.outcomes.approveAdvancedSummary": "Limites des gagnants",
  "waves.create.drops.maxSimultaneousSubmissions.label":
    "Nombre maximal de soumissions simultanées",
  "waves.create.drops.maxSimultaneousSubmissions.description":
    "Nombre maximal de soumissions simultanées par participant. Facultatif. Illimité si ce champ est vide.",
  "waves.proposalCard.contextLabel": "Proposition",
  "waves.proposalCard.summaryLabel": "Résumé",
  "waves.proposalCard.showDetails": "Afficher les détails ({count})",
  "waves.proposalCard.hideDetails": "Masquer les détails",
  "waves.proposalCard.readFull": "Lire en entier",
  "waves.proposalCard.readFullNamed": "Lire en entier : {title}",
  "waves.proposalCard.untitledProposal": "Proposition sans titre",
  "waves.proposalCard.previewAlt": "Aperçu du média pour {title}",
  "waves.proposalCard.part.one": "{count} partie",
  "waves.proposalCard.part.other": "{count} parties",
  "waves.proposalCard.media.one": "{count} média",
  "waves.proposalCard.media.other": "{count} médias",
  "waves.proposalCard.attachment.one": "{count} pièce jointe",
  "waves.proposalCard.attachment.other": "{count} pièces jointes",
  "waves.proposalCard.appearanceLabel": "Apparence de la carte de proposition",
  "waves.proposalCard.mode.standard.label": "Proposition complète",
  "waves.proposalCard.mode.standard.description":
    "Afficher le contenu original directement dans le fil.",
  "waves.proposalCard.mode.custom.label": "Carte récapitulative",
  "waves.proposalCard.mode.custom.description":
    "Afficher un titre, un texte raccourci et une image facultative.",
  "waves.proposalCard.excerptLabel": "Limite de l’aperçu du texte",
  "waves.proposalCard.excerptInputAriaLabel":
    "Nombre maximal de caractères dans l’aperçu de la proposition",
  "waves.proposalCard.characters": "caractères",
  "waves.proposalCard.excerptRangeError":
    "Saisissez un nombre entier compris entre {min} et {max}.",
  "waves.proposalCard.mediaLabel": "Image sur la carte récapitulative",
  "waves.proposalCard.settings.editLabel":
    "Modifier les paramètres des cartes de proposition",
  "waves.proposalCard.settings.layoutLabel": "Présentation de la proposition",
  "waves.proposalCard.settings.rowLabel": "Cartes de proposition",
  "waves.proposalCard.settings.toastAuthFailed":
    "L’authentification a échoué. Reconnectez votre portefeuille et réessayez.",
  "waves.proposalCard.settings.toastSaveFailedTitle":
    "Impossible d’enregistrer ces paramètres de cartes de proposition.",
  "waves.proposalCard.settings.toastRetry": "Veuillez réessayer.",
  "waves.proposalCard.tabLabelsLabel": "Libellés des onglets",
  "waves.proposalCard.tabLabelsDescription":
    "Noms affichés dans les onglets de cette Wave.",
  "waves.proposalCard.approvalsTabLabel":
    "Libellé de l’onglet des propositions",
  "waves.proposalCard.approvedTabLabel":
    "Libellé de l’onglet des propositions approuvées",
  "waves.proposalCard.tabLabels.errorTooLong":
    "Les libellés doivent comporter au maximum {max} caractères.",
  "waves.proposalCard.tabLabels.errorDuplicate":
    "Utilisez deux libellés d’onglet différents.",
  "waves.proposalCard.tabLabels.errorReserved":
    "Les libellés ne peuvent pas correspondre aux onglets existants.",
  ...FR_FR_PAGINATION_MESSAGES,
  ...FR_FR_DATE_COUNTDOWN_MESSAGES,
  "memes.quickVote.leftThisRound": "{count} restant ce tour",
  "memes.quickVote.unrated": "{count} non notés",
  "memes.quickVote.summary": "{leftThisRound}, {unrated}",
  "memes.quickVote.inMemesWave":
    "{leftThisRound}, {unrated} dans la wave memes",
  "memes.waveFooter.quickVote.label": "Vote rapide",
  "memes.waveFooter.quickVote.open": "Ouvrir le vote rapide",
  "memes.waveFooter.uncastPower.ariaLabel":
    "Pouvoir non utilisé, {power} {votingLabel} restants, {leftThisRound}, {unrated}",
  "memes.waveFooter.uncastPower.compactLeft": "Encore {count}",
  "memes.waveFooter.uncastPower.title": "Pouvoir non utilisé",
  "memes.waveFooter.uncastPower.visibleValue": "{power} {votingLabel}",
  "memes.waveFooter.uncastPower.votes": "Votes",
  "memes.waveFooter.uncastPower.votesVisible": "votes",
  ...FR_FR_DROP_REACTION_MESSAGES,
  "waves.mobile.profileFeed.title": "Flux Profile Waves",
  "waves.mobile.profileFeed.subtitle": "Drops en vedette des profile waves",
  "waves.header.postLabel.inProgress": "Publication en cours",
  "waves.profileFeed.title": "Dernières publications des Profile Waves",
  "waves.profileFeed.description":
    "Découvrez ce que la communauté partage dans les Profile Waves.",
  "waves.profileFeed.errorTitle":
    "Impossible de charger les publications de profil",
  "waves.profileFeed.errorDescription": "Actualisez cette vue pour réessayer.",
  "waves.profileFeed.emptyTitle": "Aucune publication de profil pour le moment",
  "waves.profileFeed.emptyDescription":
    "Les nouvelles publications des Profile Waves des membres apparaîtront ici.",
  "waves.leaderboard.listLabel": "Drops du classement",
  "waves.leaderboard.loadingEarlier": "Chargement des drops précédents",
  "waves.leaderboard.previousLoadError":
    "Impossible de charger les drops précédents. Sélectionnez Réessayer pour relancer le chargement.",
  "waves.leaderboard.retryEarlier": "Réessayer de charger les drops précédents",
  "waves.leaderboard.loadingMore": "Chargement de drops supplémentaires",
  "waves.leaderboard.nextLoadError":
    "Impossible de charger d’autres drops. Sélectionnez Réessayer pour relancer le chargement.",
  "waves.leaderboard.retryMore": "Réessayer de charger d’autres drops",
  "waves.leaderboard.loadMore": "Charger plus de drops",
  "waves.leaderboard.loadingMoreButton": LOADING_LABEL,
  "waves.leaderboard.grid.untitled": "Drop sans titre",
  "waves.leaderboard.grid.readFull": "Tout lire",
  "waves.leaderboard.grid.open": "Ouvrir",
  "waves.leaderboard.grid.openNamed": "Ouvrir {title}",
  "waves.leaderboard.grid.authorProfile": "Voir le profil de {author}",
  "waves.leaderboard.grid.voters.one": "{count} votant",
  "waves.leaderboard.grid.voters.other": "{count} votants",
  "waves.leaderboard.podium.place.first": "1er",
  "waves.leaderboard.podium.place.second": "2e",
  "waves.leaderboard.podium.place.third": "3e",
  "waves.leaderboard.podium.open.first": "Ouvrir la 1re place : {name}",
  "waves.leaderboard.podium.open.second": "Ouvrir la 2e place : {name}",
  "waves.leaderboard.podium.open.third": "Ouvrir la 3e place : {name}",
  "waves.leaderboard.podium.avatar": "Avatar de {name}",
  "waves.leaderboard.podium.selfNominated": "auto-nommé",
  "waves.leaderboard.podium.nominatedBy": "nommé par {nominator}",
  "waves.leaderboard.podium.outcome": "Résultat",
  "waves.leaderboard.podium.empty.title": "Aucun gagnant à afficher",
  "waves.leaderboard.podium.empty.description":
    "Cette wave s’est terminée sans aucune soumission",
  "waves.voteDetails.title": "Votes",
  "waves.voteDetails.trigger.one":
    "Voir les votants et le journal pour {count} votant",
  "waves.voteDetails.trigger.other":
    "Voir les votants et le journal pour {count} votants",
  "waves.leaderboard.grid.you": "Vous",
  "waves.leaderboard.grid.votesNow": "Votes actuels",
  "waves.leaderboard.grid.status.approved": "Approuvé",
  "waves.leaderboard.grid.status.approvingIn": "Approbation dans {time}",
  "waves.leaderboard.grid.status.reachedThreshold": "Seuil atteint",
  "waves.leaderboard.grid.status.closed": "Fermé",
  "waves.leaderboard.grid.status.needs": "Manque {amount}",
  "waves.leaderboard.grid.voteSummary.approval":
    "{reached} sur {required} {unit} atteints. Statut : {status}.",
  "waves.leaderboard.grid.voteSummary.approvalWithRealtime":
    "{reached} sur {required} {unit} atteints. Votes actuels : {votesNow} {unit}. Statut : {status}.",
  "waves.leaderboard.grid.voteSummary.standard":
    "Vote actuel : {current} {unit}. Projection : {projected} {unit}.",
  "waves.leaderboard.timeline.toggle":
    "Afficher ou masquer la chronologie des résultats",
  "waves.leaderboard.timeline.decisionTimeline": "Chronologie des résultats",
  "waves.leaderboard.timeline.announcementHistory": "Historique des annonces",
  "waves.leaderboard.timeline.paused": "En pause",
  "waves.leaderboard.timeline.nextDecisionAfter":
    "Prochain résultat après le {date}",
  "waves.leaderboard.timeline.noDecisionScheduled": "Aucun résultat planifié",
  "waves.leaderboard.timeline.noUpcomingEvents": "Aucun événement à venir",
  "waves.leaderboard.phase.nextWinnersIn": "Prochains gagnants annoncés dans",
  "waves.leaderboard.phase.countdown": "{hours} h {minutes} min",
  "waves.leaderboard.phase.countdownWithDays":
    "{days} j {hours} h {minutes} min",
  "waves.leaderboard.timeline.nextWinner": "Prochain gagnant",
  "waves.leaderboard.timeline.nextWinnerIn":
    "Prochain gagnant dans {countdown}",
  "waves.leaderboard.timeline.unit.day.one": "{count} jour",
  "waves.leaderboard.timeline.unit.day.other": "{count} jours",
  "waves.leaderboard.timeline.unit.hour.one": "{count} heure",
  "waves.leaderboard.timeline.unit.hour.other": "{count} heures",
  "waves.leaderboard.timeline.unit.minute.one": "{count} minute",
  "waves.leaderboard.timeline.unit.minute.other": "{count} minutes",
  "waves.leaderboard.timeline.unit.second.one": "{count} seconde",
  "waves.leaderboard.timeline.unit.second.other": "{count} secondes",
  "waves.leaderboard.timeline.status.next": "Suivant",
  "waves.leaderboard.timeline.status.done": "Fait",
  "waves.leaderboard.timeline.status.completed": "Terminé",
  "waves.poll.actions.viewResults": "Voir les résultats",
  "waves.poll.actions.vote": "Voter",
  "waves.poll.actions.changeVote": "Modifier le vote",
  "waves.poll.status.voted": "Voté",
  "waves.poll.status.updated": "Mis à jour",
  "waves.composer.placeholder.createDrop": "Créer un drop",
  "waves.composer.placeholder.writeChatMessage": "Écrire un message",
  "waves.composer.placeholder.dropReply": "Répondre avec un drop",
  "waves.composer.placeholder.postReply": "Publier une réponse",
  "waves.composer.placeholder.quoteDrop": "Citer un drop",
  "waves.composer.placeholder.postQuote": "Publier une citation",
  "waves.poll.composer.title": "Créer un sondage",
  "waves.poll.composer.questionPlaceholder": "Posez la question du sondage",
  "waves.poll.composer.questionRequired": "Ajoutez une question au sondage.",
  "waves.poll.composer.mode.groupLabel": "Type de réponse au sondage",
  "waves.poll.composer.mode.single": "Unique",
  "waves.poll.composer.mode.multiple": "Multiple",
  "waves.poll.composer.mode.singleDescription":
    "Les votants peuvent sélectionner une seule option.",
  "waves.poll.composer.mode.multipleDescription":
    "Les votants peuvent sélectionner plusieurs options.",
  "waves.poll.composer.optionLabel": "Option de sondage {number}",
  "waves.poll.composer.optionPlaceholder": "Option {number}",
  "waves.poll.composer.removeOption": "Supprimer l’option {number}",
  "waves.poll.composer.add": "Ajouter un sondage",
  "waves.poll.composer.addOption": "Ajouter une option",
  "waves.poll.composer.remove": "Supprimer le sondage",
  "waves.poll.composer.closingTime": "Heure de clôture",
  "waves.poll.composer.onlyDroppersCanRespond":
    "Seules les personnes autorisées à discuter peuvent répondre",
  "waves.poll.composer.anonymous": "Sondage anonyme",
  "waves.poll.composer.validation.minimumOptions":
    "Renseignez au moins {count} options.",
  "waves.poll.composer.validation.optionLength":
    "Les options peuvent contenir jusqu’à {max} caractères.",
  "waves.poll.composer.validation.uniqueOptions":
    "Les options du sondage doivent être uniques.",
  "waves.poll.composer.validation.futureClosingTime":
    "Choisissez une heure de clôture ultérieure.",
  "theMemes.documentTitle": "The Memes | Collections",
  "theMemes.description.collections": "Collections",
  "theMemes.detail.live.artwork.mintDateLabel": "Date de mint :",
  "theMemes.mint.openWebMint": "Minter sur 6529.io",
  "theMemes.mint.connect.connectedProfile": "Profil connecté",
  "theMemes.mint.connect.profileStats": "TDH : {tdh} - Niveau : {level}",
  "theMemes.mint.connect.mintForMe": "Minter pour moi",
  "theMemes.mint.connect.mintForFren": "Minter pour un fren",
  ...FR_FR_THE_MEMES_COLLECTORS_MESSAGES,
  "theMemes.sorting.regionLabel": "Tri des memes",
  "theMemes.sorting.sortBy": "Trier par",
  "theMemes.sorting.directionLegend": "Sens du tri",
  "theMemes.sorting.ascendingLabel": "Trier par ordre croissant",
  "theMemes.sorting.descendingLabel": "Trier par ordre décroissant",
  "theMemes.sorting.sortButtonLabel": "Trier par {sort}",
  "theMemes.filters.triggerAriaLabel": "{filter} : {value}",
  "theMemes.filters.year.label": "Année",
  "theMemes.filters.year.all": "Toutes les années",
  "theMemes.filters.year.option": "Année {year}",
  "theMemes.filters.season.label": "Saison",
  "theMemes.filters.season.all": "Toutes les saisons",
  "theMemes.filters.season.allForYear": "Toute l’année {year}",
  "theMemes.loading.fetching": "Chargement",
  "theMemes.empty.title": "Aucun meme trouvé",
  "theMemes.empty.description":
    "Essayez une autre saison ou une autre option de tri.",
  "theMemes.card.linkAriaLabel": "Voir {name}, carte n° {tokenId}",
  "theMemes.card.metric.editionSize": "Taille de l’édition : {value}",
  "theMemes.card.metric.collectors": "Collectionneurs : {value}",
  "theMemes.card.metric.unique": "Unique : {value}",
  "theMemes.card.metric.uniqueExMuseum": "Unique hors musée : {value}",
  "theMemes.card.metric.floorPrice": "Prix plancher : {value}",
  "theMemes.card.metric.floorPriceUnavailable": "Prix plancher : N/D",
  "theMemes.card.metric.highestOffer": "Meilleure offre : {value}",
  "theMemes.card.metric.highestOfferUnavailable": "Meilleure offre : N/D",
  "theMemes.card.metric.marketCap": "Capitalisation : {value}",
  "theMemes.card.metric.marketCapUnavailable": "Capitalisation : N/D",
  "theMemes.card.metric.volume": "Volume ({volumeType}) : {value}",
  "theMemes.sort.age": "Age",
  "theMemes.sort.editionSize": "Taille d’édition",
  "theMemes.sort.collectors": "Collectionneurs",
  "theMemes.sort.uniquePercent": "% unique",
  "theMemes.sort.uniquePercentExMuseum": "% unique hors musée",
  "theMemes.sort.floorPrice": "Prix plancher",
  "theMemes.sort.marketCap": "Capitalisation",
  "theMemes.sort.highestOffer": "Meilleure offre",
  "theMemes.volume.trigger": "Volume",
  "theMemes.volume.triggerWithValue": "Volume : {volumeType}",
  "theMemes.volume.24Hours": "24 heures",
  "theMemes.volume.7Days": "7 jours",
  "theMemes.volume.30Days": "30 jours",
  "theMemes.volume.allTime": "Tout l’historique",
  "home.mintAllowlist.label": "Votre allocation",
  "home.mintAllowlist.allocationsAriaLabel":
    "Allocations de mint pour le wallet connecté",
  "home.mintAllowlist.connectWallet":
    "Connectez votre wallet pour voir les détails.",
  "home.mintAllowlist.checking": "Vérification…",
  "home.mintAllowlist.notPublished":
    "Disponible après la publication de la distribution.",
  "home.mintAllowlist.notFound": "Aucune pour ce wallet.",
  "home.mintAllowlist.unavailable": "Temporairement indisponible.",
  "home.mintAllowlist.phase.phase0": "Phase 0",
  "home.mintAllowlist.phase.phase1": "Phase 1",
  "home.mintAllowlist.phase.phase2": "Phase 2",
  "home.mintAllowlist.phase.public": "Public",
  "home.mintAllowlist.pill.airdrop": "{phase} · {airdrop}x Airdrop",
  "home.mintAllowlist.pill.allowlist": "{phase} · {allowlist}x Allowlist",
  "home.mintAllowlist.pill.mixed":
    "{phase} · {airdrop}x Airdrop · {allowlist}x Allowlist",
  "profilePreferences.notifications.heading": "Notifications",
  "profilePreferences.notifications.ALL.label": "Toutes",
  "notifications.filter.ariaLabel": "Filtrer les notifications : {selection}",
  "notifications.filter.selected": "{count} sélectionnées",
  "notifications.filter.sheetTitle": "Filtrer les notifications",
  "notifications.status.unread": "Non lu",
  "notifications.preview.expand": "Afficher le drop complet",
  "notifications.filter.option.mentions": "Mentions",
  "notifications.filter.option.replies": "Réponses",
  "notifications.filter.option.identity": "Identité",
  "notifications.filter.option.reactions": "Réactions",
  "notifications.filter.option.invites": "Invitations",
  "notifications.filter.option.subscriptions": "Abonnements",
  ...FR_FR_TRANSFER_MESSAGES,
  ...FR_FR_THE_MEMES_MINT_SUCCESS_MESSAGES,
  ...FR_FR_THE_MEMES_MINT_PROGRESS_MESSAGES,
  "e2ee.list.pinned": "Épinglée",
  "e2ee.list.pinnedChat": "{title}, discussion épinglée",
  "e2ee.list.pinChat": "Épingler {title} en haut",
  "e2ee.list.pinDragInstructions":
    "Appuyez sur Espace pour saisir cette discussion. Utilisez les flèches pour la déplacer, Espace pour la déposer ou Échap pour annuler.",
  "e2ee.list.pinDragStarted": "Discussion épinglée saisie.",
  "e2ee.list.pinDragPosition": "Position {position}.",
  "e2ee.list.pinDragCancelled": "Réorganisation annulée.",
  "e2ee.list.pinOrderSaved": "Ordre des discussions épinglées enregistré.",
  "e2ee.list.pinOrderError":
    "Impossible d’enregistrer l’ordre des discussions épinglées. Réessayez.",
  "e2ee.info.pin": "Épingler en haut",
  "e2ee.info.unpin": "Désépingler la discussion",
  "e2ee.info.pinSyncHelp":
    "Les discussions épinglées se synchronisent de façon privée avec vos autres appareils de confiance.",
  "e2ee.info.pinLocalHelp":
    "Les discussions épinglées restent sur cet appareil jusqu’à ce que la synchronisation chiffrée soit disponible.",
  "e2ee.info.pinFailed": "Impossible de modifier l’épingle. Réessayez.",
  "e2ee.message.taskChecked": "Tâche cochée",
  "e2ee.message.taskUnchecked": "Tâche non cochée",
  "e2ee.message.imageLink": "Lien vers l’image",
  "e2ee.message.imageLinkFrom": "Image de {host}",
  "e2ee.message.markdownTable": "Tableau du message",
} satisfies Partial<Record<MessageKey, string>>;
