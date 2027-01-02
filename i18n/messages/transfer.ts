const TRANSACTION_POSITION_MESSAGE = "{position} / {label}";

export const TRANSFER_MESSAGES = {
  "transfer.modal.review": "Review transfer",
  "transfer.modal.copies.one": "{count} copy",
  "transfer.modal.copies.other": "{count} copies",
  "transfer.modal.copyDestination": "Copy destination wallet address",
  "transfer.modal.copyExtension": "Copy extension contract address",
  "transfer.modal.copyContract": "Copy token contract address",
  "transfer.modal.prepareFailed":
    "Could not prepare the transfer. Check your selection and try again.",
  "transfer.modal.destination": "Destination wallet",
  "transfer.modal.extension": "Extension contract",
  "transfer.modal.contract": "Token contract",
  "transfer.modal.done": "Done",
  "transfer.modal.checkDestination":
    "Check the address and quantity. Transfers are irreversible.",
  "transfer.modal.profile": "Level {level} · {tdh} TDH",
  "transfer.modal.reviewTitle": "Review transfer and select recipient",
  "transfer.modal.executing.one": "Executing {count} transaction",
  "transfer.modal.executing.many": "Executing {count} transactions",
  "transfer.modal.result.singleSuccess": "Transfer successful",
  "transfer.modal.result.singleFailure": "Transfer failed",
  "transfer.modal.result.singleComplete": "Transfer complete",
  "transfer.modal.result.allSuccess": "All {count} transactions successful",
  "transfer.modal.result.allFailure": "All {count} transactions failed",
  "transfer.modal.result.mixed":
    "Transfer complete: {successCount} successful, {errorCount} failed",
  "transfer.modal.statusIconAlt": "Transfer status",
  "transfer.modal.summary.oneNftOneItem":
    "You're transferring {nftCount} NFT · {itemCount} item",
  "transfer.modal.summary.oneNftManyItems":
    "You're transferring {nftCount} NFT · {itemCount} items",
  "transfer.modal.summary.manyNftsOneItem":
    "You're transferring {nftCount} NFTs · {itemCount} item",
  "transfer.modal.summary.manyNftsManyItems":
    "You're transferring {nftCount} NFTs · {itemCount} items",
  "transfer.modal.scrollForMore": "Scroll for more",
  "transfer.modal.viewTransaction": "View transaction",
  "transfer.modal.transactionPosition": TRANSACTION_POSITION_MESSAGE,
  "transfer.modal.originator": "Originator: {originator}",
  "transfer.modal.status.pending": "Pending",
  "transfer.modal.status.awaitingApproval": "Approve in your wallet",
  "transfer.modal.status.error": "Error: {message}",
  "transfer.modal.status.failedFallback": "Transaction failed",
  "transfer.modal.status.submitted": "Submitted — waiting for confirmation",
  "transfer.modal.status.success": "Successful",
  "transfer.modal.closeAriaLabel": "Close transfer dialog",
  "transfer.modal.cancel": "Cancel",
  "transfer.modal.transfer": "Transfer",
  "transfer.modal.processing": "Processing…",
  "transfer.modal.submission.pending":
    "Follow the prompts in your wallet and keep this tab open.",
  "transfer.modal.submission.complete":
    "All transactions have been completed. You can close this window now.",
  "transfer.modal.description.review":
    "Review selected NFTs and choose the destination recipient and wallet.",
  "transfer.modal.description.submission":
    "Follow wallet prompts. Each transaction will indicate its current status.",
  "transfer.modal.warning.checkRecipient":
    "Double-check the recipient address and token details before signing.",
  "transfer.modal.warning.irreversible":
    "NFT transfers are irreversible once submitted on-chain.",
  "transfer.panel.loading": "Loading transfer data",
  "transfer.panel.empty": "Select some NFTs to transfer",
  "transfer.panel.expand": "Expand panel",
  "transfer.panel.collapse": "Collapse panel",
  "transfer.panel.itemCount.one": "{count} item",
  "transfer.panel.itemCount.many": "{count} items",
  "transfer.panel.continue": "Continue",
  "transfer.quantity.decrease": "Decrease quantity",
  "transfer.quantity.increase": "Increase quantity",
  "transfer.remove": "Remove",
  "transfer.card.loading": "Loading",
  "transfer.card.notOwned": "Not owned by your connected wallet",
  "transfer.card.select": "Select",
  "transfer.card.deselect": "Deselect",
  "transfer.card.selectForTransfer": "Select NFT for transfer",
  "transfer.card.balanceTooltip":
    "Only the balance of the connected wallet is available for transfer",
  "transfer.card.imageAltFallback": "NFT image",
  "transfer.card.tdh": "TDH",
  "transfer.card.rank": "Rank {rank}",
  "recipientSelector.label": "Recipient",
  "recipientSelector.search.searching": "Searching…",
  "recipientSelector.search.charactersRemaining.one":
    "Type {count} more character",
  "recipientSelector.search.charactersRemaining.few":
    "Type {count} more characters",
  "recipientSelector.search.charactersRemaining.many":
    "Type {count} more characters",
  "recipientSelector.search.results.one": "Found {count} result",
  "recipientSelector.search.results.many": "Found {count} results",
  "recipientSelector.search.noResults": "No results.",
  "recipientSelector.search.prompt": "Type to search.",
  "recipientSelector.search.placeholder":
    "Search profile by handle, ENS or wallet",
  "recipientSelector.wallets.loading": "Loading wallets…",
  "recipientSelector.wallets.noneFound": "No wallets found for {profile}.",
  "recipientSelector.wallets.chooseDestination": "Choose destination wallet",
  "recipientSelector.profileStats": "TDH: {tdh} — Level: {level}",
  "recipientSelector.change": "Change",
  "recipientSelector.scrollForMore": "Scroll for more",
  "recipientSelector.ens.lookupFailed":
    "{name} could not be checked on Ethereum right now, so nothing was selected. Choose a recipient yourself and check the full wallet address.",
  "recipientSelector.ens.notResolved":
    "{name} does not resolve on Ethereum. Choose a recipient yourself and check the full wallet address.",
  "recipientSelector.ens.resolvesElsewhere":
    "{name} resolves on Ethereum to {address}, which is not a wallet of the results below. Choose a recipient yourself and check the full wallet address.",
} as const;

export const FR_FR_TRANSFER_MESSAGES = {
  "transfer.modal.review": "Vérifier le transfert",
  "transfer.modal.copies.one": "{count} exemplaire",
  "transfer.modal.copies.other": "{count} exemplaires",
  "transfer.modal.copyDestination":
    "Copier l’adresse du portefeuille de destination",
  "transfer.modal.copyExtension": "Copier l’adresse du contrat d’extension",
  "transfer.modal.copyContract": "Copier l’adresse du contrat du jeton",
  "transfer.modal.prepareFailed":
    "Impossible de préparer le transfert. Vérifiez votre sélection et réessayez.",
  "transfer.modal.destination": "Portefeuille de destination",
  "transfer.modal.extension": "Contrat d’extension",
  "transfer.modal.contract": "Contrat du jeton",
  "transfer.modal.done": "Terminé",
  "transfer.modal.checkDestination":
    "Vérifiez l’adresse et la quantité. Les transferts sont irréversibles.",
  "transfer.modal.profile": "Niveau {level} · {tdh} TDH",
  "transfer.modal.reviewTitle":
    "Vérifier le transfert et sélectionner le destinataire",
  "transfer.modal.executing.one": "Exécution de {count} transaction",
  "transfer.modal.executing.many": "Exécution de {count} transactions",
  "transfer.modal.result.singleSuccess": "Transfert réussi",
  "transfer.modal.result.singleFailure": "Échec du transfert",
  "transfer.modal.result.singleComplete": "Transfert terminé",
  "transfer.modal.result.allSuccess": "Les {count} transactions ont réussi",
  "transfer.modal.result.allFailure": "Les {count} transactions ont échoué",
  "transfer.modal.result.mixed":
    "Transfert terminé. Transactions réussies : {successCount}, échouées : {errorCount}",
  "transfer.modal.statusIconAlt": "État du transfert",
  "transfer.modal.summary.oneNftOneItem":
    "Vous transférez {nftCount} NFT · {itemCount} élément",
  "transfer.modal.summary.oneNftManyItems":
    "Vous transférez {nftCount} NFT · {itemCount} éléments",
  "transfer.modal.summary.manyNftsOneItem":
    "Vous transférez {nftCount} NFT · {itemCount} élément",
  "transfer.modal.summary.manyNftsManyItems":
    "Vous transférez {nftCount} NFT · {itemCount} éléments",
  "transfer.modal.scrollForMore": "Faire défiler pour en voir plus",
  "transfer.modal.viewTransaction": "Voir la transaction",
  "transfer.modal.transactionPosition": TRANSACTION_POSITION_MESSAGE,
  "transfer.modal.originator": "Origine : {originator}",
  "transfer.modal.status.pending": "En attente",
  "transfer.modal.status.awaitingApproval": "Approuvez dans votre portefeuille",
  "transfer.modal.status.error": "Erreur : {message}",
  "transfer.modal.status.failedFallback": "La transaction a échoué",
  "transfer.modal.status.submitted": "Envoyée — en attente de confirmation",
  "transfer.modal.status.success": "Réussie",
  "transfer.modal.closeAriaLabel": "Fermer la fenêtre de transfert",
  "transfer.modal.cancel": "Annuler",
  "transfer.modal.transfer": "Transférer",
  "transfer.modal.processing": "Traitement…",
  "transfer.modal.submission.pending":
    "Suivez les instructions de votre portefeuille et gardez cet onglet ouvert.",
  "transfer.modal.submission.complete":
    "Toutes les transactions sont terminées. Vous pouvez fermer cette fenêtre.",
  "transfer.modal.description.review":
    "Vérifiez les NFT sélectionnés et choisissez le destinataire et le portefeuille.",
  "transfer.modal.description.submission":
    "Suivez les instructions du portefeuille. Chaque transaction indiquera son état.",
  "transfer.modal.warning.checkRecipient":
    "Vérifiez l’adresse du destinataire et les détails du token avant de signer.",
  "transfer.modal.warning.irreversible":
    "Les transferts de NFT sont irréversibles une fois envoyés sur la blockchain.",
  "transfer.panel.loading": "Chargement des données de transfert",
  "transfer.panel.empty": "Sélectionnez des NFT à transférer",
  "transfer.panel.expand": "Développer le panneau de transfert",
  "transfer.panel.collapse": "Réduire le panneau de transfert",
  "transfer.panel.itemCount.one": "{count} élément",
  "transfer.panel.itemCount.many": "{count} éléments",
  "transfer.panel.continue": "Continuer",
  "transfer.quantity.decrease": "Réduire la quantité",
  "transfer.quantity.increase": "Augmenter la quantité",
  "transfer.remove": "Retirer",
  "transfer.card.loading": "Chargement",
  "transfer.card.notOwned": "Non détenu par votre portefeuille connecté",
  "transfer.card.select": "Sélectionner",
  "transfer.card.deselect": "Désélectionner",
  "transfer.card.selectForTransfer": "Sélectionner le NFT pour le transfert",
  "transfer.card.balanceTooltip":
    "Seuls les exemplaires détenus par le portefeuille connecté peuvent être transférés",
  "transfer.card.imageAltFallback": "Image du NFT",
  "transfer.card.tdh": "TDH",
  "transfer.card.rank": "Rang {rank}",
  "recipientSelector.label": "Destinataire",
  "recipientSelector.search.searching": "Recherche…",
  "recipientSelector.search.charactersRemaining.one":
    "Saisissez encore {count} caractère",
  "recipientSelector.search.charactersRemaining.many":
    "Saisissez encore {count} caractères",
  "recipientSelector.search.results.one": "{count} résultat trouvé",
  "recipientSelector.search.results.many": "{count} résultats trouvés",
  "recipientSelector.search.noResults": "Aucun résultat.",
  "recipientSelector.search.prompt": "Saisissez votre recherche.",
  "recipientSelector.search.placeholder":
    "Rechercher un profil par identifiant, ENS ou portefeuille",
  "recipientSelector.wallets.loading": "Chargement des portefeuilles…",
  "recipientSelector.wallets.noneFound":
    "Aucun portefeuille trouvé pour {profile}.",
  "recipientSelector.wallets.chooseDestination":
    "Choisir le portefeuille de destination",
  "recipientSelector.profileStats": "TDH : {tdh} — Niveau : {level}",
  "recipientSelector.change": "Modifier",
  "recipientSelector.scrollForMore": "Faire défiler pour en voir plus",
} satisfies Partial<Record<keyof typeof TRANSFER_MESSAGES, string>>;

export const ES_ES_TRANSFER_MESSAGES = {
  "transfer.modal.review": "Revisar transferencia",
  "transfer.modal.copies.one": "{count} copia",
  "transfer.modal.copies.other": "{count} copias",
  "transfer.modal.copyDestination":
    "Copiar la dirección de la billetera de destino",
  "transfer.modal.copyExtension":
    "Copiar la dirección del contrato de extensión",
  "transfer.modal.copyContract": "Copiar la dirección del contrato del token",
  "transfer.modal.prepareFailed":
    "No se pudo preparar la transferencia. Revisa la selección e inténtalo de nuevo.",
  "transfer.modal.destination": "Billetera de destino",
  "transfer.modal.extension": "Contrato de extensión",
  "transfer.modal.contract": "Contrato del token",
  "transfer.modal.done": "Listo",
  "transfer.modal.checkDestination":
    "Comprueba la dirección y la cantidad. Las transferencias son irreversibles.",
  "transfer.modal.profile": "Nivel {level} · {tdh} TDH",
  "transfer.modal.reviewTitle":
    "Revisar transferencia y seleccionar destinatario",
  "transfer.modal.executing.one": "Ejecutando {count} transacción",
  "transfer.modal.executing.many": "Ejecutando {count} transacciones",
  "transfer.modal.result.singleSuccess": "Transferencia correcta",
  "transfer.modal.result.singleFailure": "Transferencia fallida",
  "transfer.modal.result.singleComplete": "Transferencia completada",
  "transfer.modal.result.allSuccess":
    "Las {count} transacciones se completaron correctamente",
  "transfer.modal.result.allFailure": "Las {count} transacciones fallaron",
  "transfer.modal.result.mixed":
    "Transferencia completada: {successCount} correctas, {errorCount} fallidas",
  "transfer.modal.statusIconAlt": "Estado de la transferencia",
  "transfer.modal.summary.oneNftOneItem":
    "Estás transfiriendo {nftCount} NFT · {itemCount} elemento",
  "transfer.modal.summary.oneNftManyItems":
    "Estás transfiriendo {nftCount} NFT · {itemCount} elementos",
  "transfer.modal.summary.manyNftsOneItem":
    "Estás transfiriendo {nftCount} NFTs · {itemCount} elemento",
  "transfer.modal.summary.manyNftsManyItems":
    "Estás transfiriendo {nftCount} NFTs · {itemCount} elementos",
  "transfer.modal.scrollForMore": "Desplázate para ver más",
  "transfer.modal.viewTransaction": "Ver transacción",
  "transfer.modal.transactionPosition": TRANSACTION_POSITION_MESSAGE,
  "transfer.modal.originator": "Origen: {originator}",
  "transfer.modal.status.pending": "Pendiente",
  "transfer.modal.status.awaitingApproval": "Aprueba en tu cartera",
  "transfer.modal.status.error": "Error: {message}",
  "transfer.modal.status.failedFallback": "La transacción falló",
  "transfer.modal.status.submitted": "Enviada — esperando confirmación",
  "transfer.modal.status.success": "Correcta",
  "transfer.modal.closeAriaLabel": "Cerrar el diálogo de transferencia",
  "transfer.modal.cancel": "Cancelar",
  "transfer.modal.transfer": "Transferir",
  "transfer.modal.processing": "Procesando…",
  "transfer.modal.submission.pending":
    "Sigue las indicaciones de tu cartera y mantén esta pestaña abierta.",
  "transfer.modal.submission.complete":
    "Todas las transacciones han terminado. Ya puedes cerrar esta ventana.",
  "transfer.modal.description.review":
    "Revisa los NFTs seleccionados y elige el destinatario y la cartera de destino.",
  "transfer.modal.description.submission":
    "Sigue las indicaciones de la cartera. Cada transacción mostrará su estado.",
  "transfer.modal.warning.checkRecipient":
    "Comprueba la dirección del destinatario y los datos del token antes de firmar.",
  "transfer.modal.warning.irreversible":
    "Las transferencias de NFTs son irreversibles una vez enviadas a la cadena.",
  "transfer.panel.loading": "Cargando datos de transferencia",
  "transfer.panel.empty": "Selecciona NFTs para transferir",
  "transfer.panel.expand": "Expandir panel de transferencia",
  "transfer.panel.collapse": "Contraer panel de transferencia",
  "transfer.panel.itemCount.one": "{count} elemento",
  "transfer.panel.itemCount.many": "{count} elementos",
  "transfer.panel.continue": "Continuar",
  "transfer.quantity.decrease": "Reducir cantidad",
  "transfer.quantity.increase": "Aumentar cantidad",
  "transfer.remove": "Quitar",
  "transfer.card.loading": "Cargando",
  "transfer.card.notOwned": "No pertenece a tu cartera conectada",
  "transfer.card.select": "Seleccionar",
  "transfer.card.deselect": "Deseleccionar",
  "transfer.card.selectForTransfer": "Seleccionar NFT para transferir",
  "transfer.card.balanceTooltip":
    "Solo se pueden transferir las copias que hay en la cartera conectada",
  "transfer.card.imageAltFallback": "Imagen del NFT",
  "transfer.card.tdh": "TDH",
  "transfer.card.rank": "Posición {rank}",
  "recipientSelector.label": "Destinatario",
  "recipientSelector.search.searching": "Buscando…",
  "recipientSelector.search.charactersRemaining.one":
    "Escribe {count} carácter más",
  "recipientSelector.search.charactersRemaining.many":
    "Escribe {count} caracteres más",
  "recipientSelector.search.results.one": "{count} resultado encontrado",
  "recipientSelector.search.results.many": "{count} resultados encontrados",
  "recipientSelector.search.noResults": "No hay resultados.",
  "recipientSelector.search.prompt": "Escribe para buscar.",
  "recipientSelector.search.placeholder":
    "Buscar perfil por usuario, ENS o cartera",
  "recipientSelector.wallets.loading": "Cargando carteras…",
  "recipientSelector.wallets.noneFound":
    "No se encontraron carteras para {profile}.",
  "recipientSelector.wallets.chooseDestination": "Elige la cartera de destino",
  "recipientSelector.profileStats": "TDH: {tdh} — Nivel: {level}",
  "recipientSelector.change": "Cambiar",
  "recipientSelector.scrollForMore": "Desplázate para ver más",
} satisfies Partial<Record<keyof typeof TRANSFER_MESSAGES, string>>;

export const DE_DE_TRANSFER_MESSAGES = {
  "transfer.modal.review": "Transfer prüfen",
  "transfer.modal.copies.one": "{count} Exemplar",
  "transfer.modal.copies.other": "{count} Exemplare",
  "transfer.modal.copyDestination": "Adresse des Ziel-Wallets kopieren",
  "transfer.modal.copyExtension": "Adresse des Erweiterungsvertrags kopieren",
  "transfer.modal.copyContract": "Adresse des Token-Vertrags kopieren",
  "transfer.modal.prepareFailed":
    "Die Übertragung konnte nicht vorbereitet werden. Prüfe deine Auswahl und versuche es erneut.",
  "transfer.modal.destination": "Ziel-Wallet",
  "transfer.modal.extension": "Erweiterungsvertrag",
  "transfer.modal.contract": "Token-Vertrag",
  "transfer.modal.done": "Fertig",
  "transfer.modal.checkDestination":
    "Prüfe die Adresse und die Menge. Transfers sind unwiderruflich.",
  "transfer.modal.profile": "Level {level} · {tdh} TDH",
  "transfer.modal.reviewTitle": "Transfer prüfen und Empfänger auswählen",
  "transfer.modal.executing.one": "{count} Transaktion wird ausgeführt",
  "transfer.modal.executing.many": "{count} Transaktionen werden ausgeführt",
  "transfer.modal.result.singleSuccess": "Transfer erfolgreich",
  "transfer.modal.result.singleFailure": "Transfer fehlgeschlagen",
  "transfer.modal.result.singleComplete": "Transfer abgeschlossen",
  "transfer.modal.result.allSuccess":
    "Alle {count} Transaktionen waren erfolgreich",
  "transfer.modal.result.allFailure":
    "Alle {count} Transaktionen sind fehlgeschlagen",
  "transfer.modal.result.mixed":
    "Transfer abgeschlossen: {successCount} erfolgreich, {errorCount} fehlgeschlagen",
  "transfer.modal.statusIconAlt": "Transferstatus",
  "transfer.modal.summary.oneNftOneItem":
    "Du überträgst {nftCount} NFT · {itemCount} Element",
  "transfer.modal.summary.oneNftManyItems":
    "Du überträgst {nftCount} NFT · {itemCount} Elemente",
  "transfer.modal.summary.manyNftsOneItem":
    "Du überträgst {nftCount} NFTs · {itemCount} Element",
  "transfer.modal.summary.manyNftsManyItems":
    "Du überträgst {nftCount} NFTs · {itemCount} Elemente",
  "transfer.modal.scrollForMore": "Scrollen, um mehr zu sehen",
  "transfer.modal.viewTransaction": "Transaktion anzeigen",
  "transfer.modal.transactionPosition": TRANSACTION_POSITION_MESSAGE,
  "transfer.modal.originator": "Ursprung: {originator}",
  "transfer.modal.status.pending": "Ausstehend",
  "transfer.modal.status.awaitingApproval": "In deiner Wallet genehmigen",
  "transfer.modal.status.error": "Fehler: {message}",
  "transfer.modal.status.failedFallback": "Transaktion fehlgeschlagen",
  "transfer.modal.status.submitted": "Übermittelt — Bestätigung ausstehend",
  "transfer.modal.status.success": "Erfolgreich",
  "transfer.modal.closeAriaLabel": "Transferdialog schließen",
  "transfer.modal.cancel": "Abbrechen",
  "transfer.modal.transfer": "Übertragen",
  "transfer.modal.processing": "Verarbeitung…",
  "transfer.modal.submission.pending":
    "Folge den Anweisungen in deiner Wallet und lasse diesen Tab geöffnet.",
  "transfer.modal.submission.complete":
    "Alle Transaktionen sind abgeschlossen. Du kannst dieses Fenster schließen.",
  "transfer.modal.description.review":
    "Prüfe die ausgewählten NFTs und wähle Empfänger und Ziel-Wallet.",
  "transfer.modal.description.submission":
    "Folge den Wallet-Anweisungen. Jede Transaktion zeigt ihren aktuellen Status.",
  "transfer.modal.warning.checkRecipient":
    "Prüfe vor dem Signieren die Empfängeradresse und die Token-Details.",
  "transfer.modal.warning.irreversible":
    "NFT-Transfers können nach der Übermittlung an die Blockchain nicht rückgängig gemacht werden.",
  "transfer.panel.loading": "Transferdaten werden geladen",
  "transfer.panel.empty": "Wähle NFTs für den Transfer aus",
  "transfer.panel.expand": "Transferbereich erweitern",
  "transfer.panel.collapse": "Transferbereich reduzieren",
  "transfer.panel.itemCount.one": "{count} Element",
  "transfer.panel.itemCount.many": "{count} Elemente",
  "transfer.panel.continue": "Weiter",
  "transfer.quantity.decrease": "Menge verringern",
  "transfer.quantity.increase": "Menge erhöhen",
  "transfer.remove": "Entfernen",
  "transfer.card.loading": "Wird geladen",
  "transfer.card.notOwned": "Nicht in deiner verbundenen Wallet",
  "transfer.card.select": "Auswählen",
  "transfer.card.deselect": "Auswahl aufheben",
  "transfer.card.selectForTransfer": "NFT für Transfer auswählen",
  "transfer.card.balanceTooltip":
    "Nur der Bestand der verbundenen Wallet kann übertragen werden",
  "transfer.card.imageAltFallback": "NFT-Bild",
  "transfer.card.tdh": "TDH",
  "transfer.card.rank": "Rang {rank}",
  "recipientSelector.label": "Empfänger",
  "recipientSelector.search.searching": "Suche…",
  "recipientSelector.search.charactersRemaining.one":
    "Gib noch {count} Zeichen ein",
  "recipientSelector.search.charactersRemaining.many":
    "Gib noch {count} Zeichen ein",
  "recipientSelector.search.results.one": "{count} Ergebnis gefunden",
  "recipientSelector.search.results.many": "{count} Ergebnisse gefunden",
  "recipientSelector.search.noResults": "Keine Ergebnisse.",
  "recipientSelector.search.prompt": "Zum Suchen tippen.",
  "recipientSelector.search.placeholder":
    "Profil nach Handle, ENS oder Wallet suchen",
  "recipientSelector.wallets.loading": "Wallets werden geladen…",
  "recipientSelector.wallets.noneFound":
    "Keine Wallets für {profile} gefunden.",
  "recipientSelector.wallets.chooseDestination": "Ziel-Wallet auswählen",
  "recipientSelector.profileStats": "TDH: {tdh} — Stufe: {level}",
  "recipientSelector.change": "Ändern",
  "recipientSelector.scrollForMore": "Scrollen, um mehr zu sehen",
} satisfies Partial<Record<keyof typeof TRANSFER_MESSAGES, string>>;
