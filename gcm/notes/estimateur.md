# Estimateur de chantier : points à faire valider par GCM

Page : estimer.html. Fichiers : assets/js/carte-chantier.js (carte, services IGN, mesures), assets/js/estimateur.js (calcul, affichage, partage, devis), assets/css/estimateur.css, assets/data/grille-estimation.json (tous les prix et rendements).

Rien n'est envoyé à un serveur de GCM : la page interroge seulement les services publics de l'IGN (adresse, cadastre, BD TOPO, itinéraire, photo aérienne) et OpenFreeMap pour le plan. La demande de devis ouvre un courriel prérempli vers gcmtp@gcmtp.fr dans la messagerie du visiteur.

## À valider avant toute mise en ligne

Tous les chiffres sont dans grille-estimation.json, un couple [minimum, maximum] hors taxes par ligne. Ils forment une grille de démonstration, cohérente avec les ordres de grandeur du marché, mais aucun ne vient de GCM.

- Démolition : prix au m² de plancher par structure (métallique 30 à 50, maçonnerie 45 à 75, béton armé 60 à 95), installation 4 000 à 6 000, majoration de 20 % au delà de 4 niveaux et de 10 % en mitoyenneté, rendement de 600 m² par semaine, gravats inertes et métaux par m² (0,45 à 1,2 t de gravats).
- Désamiantage : prix au m² par matériau (dalles et colles, toiture en fibres ciment, flocage ou calorifugeage, enduits), préparation et confinement 6 000 à 12 000, majoration de 15 % en site occupé, rendements par semaine.
- Terrassement : 16 à 28 €/m³ avec évacuation, 9 à 15 €/m³ en réemploi, 350 m³ par jour, densité 1,8 t/m³.
- Voirie : trottoir 70 à 120 €/m², parking 55 à 90 €/m², voirie lourde 85 à 130 €/m², 900 m² par semaine.
- Réseaux : 180 à 260 € le mètre, suppléments de diamètre et de profondeur, un regard tous les 40 m (900 à 1 800 €), 25 m par jour.
- Concassage : 5 à 9 €/t, amenée et repli 2 500 à 4 500, 400 t par jour.
- Matériaux recyclés : prix à la tonne des graves 0/31,5 et 0/80, du sable recyclé et du concassé 20/40, rotations de 28 t à 90 à 140 € plus 1,6 €/km. Confirmer la liste exacte des produits vendus.
- Location : prix par jour des six engins et du conducteur (350 à 450 €).
- Transport : 250 à 400 € par engin lourd plus 9 à 12 €/km, majoration d'éloignement selon le temps de route depuis Bouxwiller (0 jusqu'à 30 min, 2 à 4 % jusqu'à 1 h, 4 à 7 % jusqu'à 1 h 30, 7 à 12 % au delà).
- Installation mutualisée : la plus grosse installation, plus 30 % des autres.
- Recyclage : environ 1 kg de CO2 par km de semi chargé, retours à vide non comptés, présenté comme un ordre de grandeur.
- Démarches affichées (à relire par le service travaux) : repérage amiante avant travaux si le permis est antérieur au 1er juillet 1997, plan de retrait transmis un mois avant à l'inspection du travail, à la CARSAT et à l'OPPBTP, DT et DICT, permis de démolir selon la commune, diagnostic PEMD au delà de 1 000 m² de plancher, arrêté de voirie sur le domaine public.
- Mention affichée partout : « Grille de démonstration à valider par GCM », « Estimation indicative hors taxes », « un chargé d'affaires confirme le prix après une visite du chantier ».

Les fourchettes de l'accueil et de l'estimateur viennent de la même grille et du même arrondi : démolition de 1 200 m², 58 000 à 96 000 € ; terrassement de 3 000 m², 31 500 à 54 500 € ; voirie de 1 500 m², 85 500 à 140 000 €. Si la grille change, les deux pages suivent.

## Limites connues

- La BD TOPO donne l'emprise, la hauteur, le nombre d'étages, l'année, l'usage et parfois les matériaux. Les étages manquent souvent : la page estime alors un niveau par 3 m de hauteur et l'indique. Les sous sols ne sont pas connus.
- L'année de construction de la BD TOPO n'est pas celle du permis : l'alerte amiante s'affiche avant 1997 et quand l'année est inconnue, par prudence.
- La structure (métallique, maçonnerie, béton) est déduite des matériaux et de l'usage : elle est toujours affichée comme modifiable.
- L'itinéraire IGN est calculé en voiture, hors circulation et sans contrainte poids lourd. Sans réponse du service, la distance est estimée à vol d'oiseau majorée de 30 %.
- Toutes les quantités restent saisissables à la main : sans WebGL, hors ligne ou si l'IGN ne répond pas, la page le dit sobrement et le calcul continue.
- Le lien de partage contient tout l'état de la simulation dans l'adresse (après le #) : il ne passe par aucun serveur.
- Le courriel de devis dépend de la messagerie du visiteur. Le bouton « Copier le récapitulatif » sert de secours.
- L'exemple (?exemple=1) est un bâtiment d'activité réel du Bas Rhin, désigné seulement « Exemple », sans adresse ni nom.

## Mode d'emploi court

1. Chercher l'adresse dans la carte (ou « Ma position »), puis cliquer sur le bâtiment : la parcelle, le bâtiment et le trajet depuis Bouxwiller s'affichent, les quantités se préremplissent.
2. Cocher les travaux, corriger les quantités et les options si besoin. Les outils « Surface » et « Longueur » de la carte mesurent une emprise de terrassement ou de voirie et une longueur de réseau.
3. Lire le résultat : fourchette, détail par poste, planning, engins, recyclage, démarches. « Copier le lien » garde la simulation, « Imprimer » donne une fiche A4, « Demander un devis » prépare le courriel.

Paramètres utiles : ?travaux=demolition&surface=1200 (depuis l'accueil), ?exemple=1 (démonstration), ?capture=1 (page figée pour les captures).
