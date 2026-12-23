# Estimateur de chantier : points à faire valider par GCM

Page : estimer.html. Fichiers : assets/js/carte-chantier.js (carte, services IGN, mesures), assets/js/estimateur.js (calcul, affichage, partage, devis), assets/css/estimateur.css, assets/data/grille-estimation.json (tous les prix et rendements).

Rien n'est envoyé à un serveur de GCM : la page interroge seulement les services publics de l'IGN (adresse, cadastre, BD TOPO, itinéraire, photo aérienne) et OpenFreeMap pour le plan. La demande de devis ouvre un courriel prérempli vers gcmtp@gcmtp.fr dans la messagerie du visiteur.

## À valider avant toute mise en ligne

Tous les chiffres sont dans grille-estimation.json, un couple [minimum, maximum] hors taxes par ligne. Ils forment une grille de démonstration, cohérente avec les ordres de grandeur du marché, mais aucun ne vient de GCM.

- Démolition : prix au m² de plancher par structure (métallique 30 à 50, maçonnerie 45 à 75, béton armé 60 à 95), installation 4 000 à 6 000, majoration de 20 % au delà de 4 niveaux et de 10 % en mitoyenneté, rendement de 600 m² par semaine (plus rapide en métallique, plus lent en béton), gravats inertes et métaux par m² (0,45 à 1,2 t de gravats).
- Désamiantage : prix au m² par matériau (dalles et colles 35 à 60, toiture en fibres ciment 25 à 45, flocage ou calorifugeage 90 à 160, enduits 60 à 110), préparation et confinement 6 000 à 12 000, majoration de 15 % en site occupé, rendements de 80 à 400 m² par semaine selon le matériau.
- Terrassement : 16 à 28 €/m³ avec évacuation, 9 à 15 €/m³ en réemploi, installation 2 500 à 4 000, 350 m³ par jour, densité 1,8 t/m³.
- Voirie : trottoir 70 à 120 €/m², parking 55 à 90 €/m², voirie lourde 85 à 130 €/m², 900 m² par semaine.
- Réseaux : 180 à 260 € le mètre, suppléments de diamètre et de profondeur, un regard tous les 40 m (900 à 1 800 €), 25 m par jour, plus lent au delà de 2,5 m.
- Concassage : 5 à 9 €/t, amenée et repli 2 500 à 4 500, 400 t par jour.
- Matériaux recyclés : prix à la tonne des graves 0/31,5 et 0/80, du sable recyclé et du concassé 20/40, rotations de 28 t à 90 à 140 € plus 1,6 €/km. Confirmer la liste exacte des produits vendus.
- Location : prix par jour des six engins (pelles de 8, 14 et 25 t, chargeuse, compacteur, tombereau) et du conducteur (350 à 450 €). Confirmer le parc proposé à la location.
- Transport : 250 à 400 € par engin lourd plus 9 à 12 €/km, majoration d'éloignement selon le temps de route depuis Bouxwiller (0 jusqu'à 30 min, 2 à 4 % jusqu'à 1 h, 4 à 7 % jusqu'à 1 h 30, 7 à 12 % au delà). Le transport n'est compté que lorsque le lieu ou la distance est connu, comme sur l'accueil.
- Installation commune à plusieurs postes : la plus grosse installation, plus 30 % des autres.
- Planning : désamiantage d'abord, démolition ensuite, concassage dès la moitié de la démolition, terrassement, réseaux dès la moitié du terrassement, voirie à la fin, location en parallèle. Les barres pleines donnent la durée courte, les hachures la marge.
- Engins mobilisés : noms génériques (pelles de démolition, pince et cisaille de tri, pelle à grande hauteur, unité de décontamination, pelles hydrauliques, camions bennes, concasseur mobile, finisseur, compacteur), sans tonnage ni modèle. À remplacer par le parc réel si GCM le souhaite.
- Recyclage : rotations de semis de 28 t, environ 1 kg de CO2 par km de semi chargé, retours à vide non comptés, présenté comme un ordre de grandeur. Sans lieu, les rotations sont comptées sur 25 km.
- Démarches affichées (à relire par le service travaux) : repérage amiante avant travaux si le permis est antérieur au 1er juillet 1997, plan de retrait transmis un mois avant à l'inspection du travail, à la CARSAT et à l'OPPBTP, DT et DICT avant de démolir, de terrasser ou d'intervenir sur les réseaux, permis de démolir selon la commune et la situation du bâtiment, diagnostic PEMD au delà de 1 000 m² de plancher, autorisation du gestionnaire de la voirie sur le domaine public.
- Mentions affichées : « Grille de démonstration à valider par GCM », « Estimation indicative hors taxes », « un chargé d'affaires confirme le prix après une visite du chantier ».

Les fourchettes de l'accueil et de l'estimateur viennent de la même grille et du même arrondi : démolition de 1 200 m², 58 000 à 96 000 € ; terrassement de 3 000 m², 31 500 à 54 500 € ; voirie de 1 500 m², 85 500 à 140 000 €. Si la grille change, les deux pages suivent.

## Limites connues

- La BD TOPO donne l'emprise, la hauteur, le nombre d'étages, l'année, l'usage et parfois les matériaux. Les étages manquent souvent : la page estime alors un niveau par 3 m de hauteur et l'indique. Les sous sols ne sont pas connus.
- L'année de construction de la BD TOPO n'est pas celle du permis : l'alerte amiante s'affiche jusqu'en 1997 inclus et quand l'année est inconnue, par prudence.
- La structure (métallique, maçonnerie, béton) est déduite des matériaux et de l'usage : elle est toujours affichée comme modifiable.
- L'itinéraire IGN est calculé en voiture, hors circulation et sans contrainte poids lourd. Sans réponse du service, la distance est estimée à vol d'oiseau majorée de 30 % et la zone vient des isochrones du site.
- Toutes les quantités restent saisissables à la main : sans WebGL, hors ligne ou si l'IGN ne répond pas, la page le dit sobrement et le calcul continue.
- Le lien de partage contient tout l'état de la simulation dans l'adresse (après le #) : il ne passe par aucun serveur.
- Le courriel de devis dépend de la messagerie du visiteur. Le bouton « Copier le récapitulatif » et le téléphone servent de secours.
- L'exemple (?exemple=1) est un bâtiment d'activité réel du Bas Rhin, désigné seulement « Exemple », sans adresse ni nom.

## Mode d'emploi court

- Le lieu : chercher l'adresse dans la carte (ou « Ma position »), puis cliquer sur le bâtiment. La parcelle, le bâtiment et le trajet depuis Bouxwiller s'affichent, les quantités se préremplissent. Les outils « Surface » et « Longueur » mesurent une emprise de terrassement ou de voirie et une longueur de réseau.
- Les travaux : cocher les postes, corriger les quantités et les options si besoin. Le total reste visible en haut du panneau sur ordinateur, dans la barre basse sur mobile.
- Le résultat : fourchette, répartition par société, détail par poste, planning, engins, recyclage, démarches. « Partager » copie le lien de la simulation (ou ouvre le partage du téléphone), « Imprimer » donne une fiche A4, « Demander un devis » prépare le courriel.

Paramètres utiles : ?travaux=demolition&surface=1200 (depuis l'accueil), ?exemple=1 (démonstration), ?capture=1 (page figée pour les captures).
