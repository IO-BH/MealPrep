/*
 * All user-facing text lives here. English is the fallback for any missing Spanish key.
 * Plural forms use key.one / key.other with {n}. Lists use "|" separators.
 */

const en = {
  'common.cancel': 'Cancel', 'common.confirm': 'Confirm', 'common.close': 'Close', 'common.back': 'Back',
  'common.edit': 'Edit', 'common.none': 'None',

  'app.name': 'Meal Prep Planner', 'app.tagline': 'Offline · saved on this device',
  'menu.open': 'Open menu', 'menu.close': 'Close menu', 'lang.change': 'Change language',
  'menu.theme': 'Theme', 'menu.language': 'Language: English', 'menu.dataTitle': 'Data and backups',
  'menu.restore': 'Restore data from backup', 'menu.download': 'Download data backup',
  'menu.downloadUnreadable': 'Download unreadable data', 'menu.install': 'Install app',
  'menu.help': 'Help & documentation', 'menu.clearWeek': 'Clear this week’s meal plan…',
  'menu.wipeData': 'Delete all ingredients and pantry data…',

  'title.week': 'Weekly Planner', 'title.plan': 'Meals for This Week', 'title.pantry': 'Pantry',
  'title.shop': 'Shopping', 'title.ings': 'Ingredients', 'title.help': 'Help',
  'nav.planner': 'Planner', 'nav.meals': 'Meals', 'nav.pantry': 'Pantry', 'nav.shopping': 'Shopping',
  days: 'Mon|Tue|Wed|Thu|Fri|Sat|Sun', slots: 'Lunch|Dinner|Snack',

  'week.title': 'Weekly schedule', 'week.restore': 'Restore default schedule',
  'week.help': 'Turn off meals for events or dining out. Active slots set the weekly target.',
  'week.active.one': '{n} active meal portion', 'week.active.other': '{n} active meal portions',
  'week.planned': 'Assigned to meals: {n} · open meals: {meals}',
  'week.distribute': 'Distribute portions', 'week.distributed': 'Active portions distributed across open meals',
  'week.restored': 'Default weekly schedule restored',

  'meals.title': 'Meals for this week', 'meals.add': '+ Meal', 'meals.fallback': 'Meal {n}',
  'meals.servings.one': '{n} serving', 'meals.servings.other': '{n} servings',
  'meals.cooked': '✓ Cooked', 'meals.notCounted': 'not counted',
  'meals.protein': 'Protein', 'meals.carb': 'Carb', 'meals.style': 'Style',
  'meals.noneOfType': 'No {type} ingredients yet', 'meals.nothingToChoose': 'Nothing to choose yet',
  'meals.name': 'Meal name', 'meals.servingsLabel': 'Servings', 'meals.decrease': 'Decrease servings',
  'meals.increase': 'Increase servings', 'meals.portions': 'portions',
  'meals.dressings': 'Dressings', 'meals.cold': 'Cold vegetables', 'meals.hot': 'Hot vegetables',
  'meals.updateRecipe': 'Update saved recipe', 'meals.saveRecipe': 'Save as recipe', 'meals.more': 'More actions',
  'meals.autoName': 'Use automatic name', 'meals.duplicate': 'Duplicate meal',
  'meals.saveAsNew': 'Save as new recipe', 'meals.markNotCooked': 'Mark as not cooked',
  'meals.remove': 'Remove from this week', 'meals.empty': 'No meals yet.', 'meals.addFirst': '+ Add your first meal',
  'meals.recipeSaved': 'Recipe saved', 'meals.recipeUpdated': 'Recipe updated', 'meals.duplicated': 'Meal duplicated',
  'meals.uncookTitle': 'Mark this meal as not cooked?',
  'meals.uncookText': 'It will count toward shopping again. Pantry stock that was already used is not restored.',
  'meals.removeTitle': 'Remove this meal from the weekly plan?',
  'meals.removeText': 'The saved recipe and ingredient information will remain available.',
  'meals.removed': 'Meal removed from this week', 'meals.removeAction': 'Remove from week',

  'add.title': 'Add meal', 'add.saved': '★ Choose a saved recipe',
  'add.savedHelp': 'Add a favorite, recent, or matching recipe to this week',
  'add.scratch': '＋ Start from scratch', 'add.scratchHelp': 'Build a new meal for this week',

  'saved.title': 'Saved recipes', 'saved.search': 'Search recipes or ingredients',
  'saved.f.All': 'All', 'saved.f.Favorites': 'Favorites', 'saved.f.Recent': 'Recent',
  'saved.f.Protein': 'Protein', 'saved.f.Carb': 'Carb', 'saved.f.Style': 'Style', 'saved.f.Ingredient': 'Ingredient',
  'saved.favorite': 'Favorite', 'saved.use': 'Add to this week', 'saved.delete': 'Delete saved recipe',
  'saved.selected': '{n}/{total} selected', 'saved.empty': 'No saved recipes match.',
  'saved.added': 'Recipe added to this week', 'saved.deleteTitle': 'Delete this saved recipe?',
  'saved.deleteText': 'Meals already added to this week will remain.', 'saved.deleteAction': 'Delete saved recipe',
  'saved.deleted': 'Saved recipe deleted',

  'pantry.title': 'Pantry', 'pantry.manage': 'Ingredients', 'pantry.cook': 'Cook meals and update pantry',
  'pantry.search': 'Search pantry', 'pantry.package': 'package', 'pantry.noPackage': 'no package configured',
  'pantry.less': 'Remove {name} from pantry', 'pantry.more': 'Add {name} to pantry',
  'pantry.quantity': '{name} pantry quantity', 'pantry.noMatch': 'No pantry ingredients match this search.',
  'pantry.empty': 'No ingredients yet. Tap Ingredients to add some.',
  'cook.none': 'No uncooked meals this week', 'cook.title': 'Subtract used ingredients from pantry?',
  'cook.text.one': 'This reduces pantry stock for {n} meal and marks it as cooked.',
  'cook.text.other': 'This reduces pantry stock for {n} meals and marks them as cooked.',
  'cook.action': 'Cook meals and update pantry', 'cook.done': 'Pantry updated for cooked meals',

  'shop.title': 'Shopping list', 'sort.label': 'Sort:', 'sort.category': 'Category', 'sort.name': 'Name',
  'sort.needed': 'Still needed', 'sort.type': 'Type',
  'shop.defaults': 'Weekly defaults', 'shop.defaultsHelp': 'Recurring ingredients that join the main shopping list.',
  'shop.addDefault': '+ Weekly default', 'shop.receive': 'Add checked purchases to pantry',
  'shop.copy': 'Copy shopping list', 'shop.uncheck': 'Uncheck all',
  'shop.empty': 'Nothing is currently needed.', 'shop.inCart': 'In cart',
  'shop.left': '{qty} {unit} left over', 'shop.noPackage': 'No package configured',
  'shop.src.meals': 'Meals', 'shop.src.essential': 'Weekly default',
  'shop.copyNothing': 'Nothing to copy', 'shop.copied': 'Shopping list copied',
  'shop.copyManual': 'Copy this shopping list', 'shop.copyUnavailable': 'Clipboard access was unavailable',
  'shop.checkFirst': 'Check purchased items first', 'shop.received': 'Checked purchases added to pantry',

  'essential.title': 'Add weekly default', 'essential.nameLabel': 'Item name', 'essential.placeholder': 'Example: Milk',
  'essential.save': 'Add to shopping list', 'essential.empty': 'No weekly defaults yet.',
  'essential.qtyFor': 'Quantity for {name}', 'essential.remove': 'Remove {name}',
  'essential.removeTitle': 'Remove this weekly default?',
  'essential.removeText': '{name} will no longer be added to the shopping list.',
  'essential.removeAction': 'Remove default', 'essential.removed': 'Weekly default removed',
  'essential.errEmpty': 'Enter an item name', 'essential.exists': 'Already a weekly default. It is switched on.',
  'essential.added': 'Weekly default added to the shopping list',

  'ings.title': 'Ingredients', 'ings.add': '+ Ingredient', 'ings.search': 'Search ingredients',
  'ings.allTypes': 'All types', 'ings.perServing': '/ serving', 'ings.noMatch': 'No ingredients found.',
  'ings.empty': 'No ingredients yet. Tap + Ingredient to add one.',
  'ing.new': 'New ingredient', 'ing.edit': 'Edit ingredient', 'ing.name': 'Name', 'ing.type': 'Ingredient type',
  'ing.amount': 'Amount needed per serving', 'ing.unit': 'Unit', 'ing.customUnit': 'Custom unit',
  'ing.parent': 'Parent dressing', 'ing.packages': 'Purchase package sizes', 'ing.addPackage': '+ Package size',
  'ing.packageLabel': 'Package name', 'ing.packageQty': 'Quantity', 'ing.removePackage': 'Remove package',
  'ing.notes': 'Notes', 'ing.save': 'Save ingredient', 'ing.delete': 'Delete…', 'ing.deleteAria': 'Delete {name}',
  'ing.errEmpty': 'Enter an ingredient name', 'ing.errDuplicate': 'An ingredient named “{name}” already exists',
  'ing.errMissing': 'That ingredient no longer exists', 'ing.saved': 'Ingredient saved',
  'ing.deleteTitle': 'Delete this ingredient?',
  'ing.deleteText.one': '{name} will be removed. 1 planned or saved meal uses it.',
  'ing.deleteText.other': '{name} will be removed. {n} planned or saved meals use it.',
  'ing.deleteAction': 'Delete ingredient', 'ing.deleted': 'Ingredient deleted',

  'clear.title': 'Clear all meals from this week?',
  'clear.text': 'Saved recipes, ingredients, pantry stock, and weekly settings will remain.',
  'clear.action': 'Clear weekly plan', 'clear.done': 'Weekly meal plan cleared',
  'wipe.title': 'Delete all ingredients and pantry stock?',
  'wipe.text': 'This removes ingredient definitions, package sizes, pantry quantities, and weekly defaults. Download a backup first if needed.',
  'wipe.action': 'Delete ingredient and pantry data', 'wipe.done': 'Ingredient and pantry data deleted',

  'theme.title': 'Theme', 'theme.intro': 'Choose a preset or create a custom color scheme.',
  'theme.presets': 'Preset themes', 'theme.custom': 'Custom theme', 'theme.main': 'Main color',
  'theme.accent': 'Accent color', 'theme.light': 'Use as light theme', 'theme.dark': 'Use as dark theme',
  'theme.preview': 'Preview', 'theme.readable': 'Readable text', 'theme.example': 'Example button',
  'theme.accessibility': 'Accessibility details', 'theme.selected': '{name} theme selected',
  'theme.customApplied': 'Custom theme applied', 'theme.contrast': 'Contrast check',
  'theme.primary': 'Primary: {ratio}:1', 'theme.secondary': 'Secondary: {ratio}:1',
  'theme.auto': 'Text colors are selected automatically.',
  'theme.name.sunset': 'Sunset', 'theme.name.espresso': 'Espresso', 'theme.name.sage': 'Sage',
  'theme.name.ocean': 'Ocean', 'theme.name.berry': 'Berry', 'theme.name.slate': 'Slate',

  'backup.title': 'Restore this backup?', 'backup.intro': 'Review the backup before replacing data on this device.',
  'backup.restoreBtn': 'Restore this backup', 'backup.date': 'Backup date', 'backup.unknownDate': 'Date not available',
  'backup.ingredients': 'Ingredients', 'backup.recipes': 'Saved recipes', 'backup.meals': 'Meals in weekly plan',
  'backup.essentials': 'Weekly defaults',
  'backup.older': 'Older MealPrep backup detected. It will be upgraded during restoration.',
  'backup.invalid': 'This file is not a valid MealPrep backup. Your current data was not changed.',
  'backup.restored': 'MealPrep data restored successfully',
  'backup.restoreFailed': 'The backup could not be restored. Your current data was preserved.',
  'backup.downloaded': 'Data backup downloaded',
  'data.unreadable': 'Saved data could not be read. A copy was kept. Open the menu to download it.',
  'data.saveFailed': 'Could not save to this device. Download a backup now.',

  'help.title': 'Help', 'help.quickTitle': 'Quick start',
  'help.quick1': 'In Pantry, tap Ingredients and add what you buy and cook with, including package sizes.',
  'help.quick2': 'In Planner, switch off meals you will skip. Active slots set the weekly portion target.',
  'help.quick3': 'In Meals, add meals and choose ingredients and servings.',
  'help.quick4': 'In Shopping, review what is missing. Tick items as you buy them, then add them to the pantry.',
  'help.quick5': 'After cooking, tap Cook meals and update pantry.',
  'help.installTitle': 'Install on Android',
  'help.installText': 'Host this folder over HTTPS, open it in Chrome or Edge, then choose Install app. After the first successful load, the app works offline.',
  'help.dataTitle': 'Data and backups',
  'help.dataText': 'Data is stored locally in this browser. Download data backups regularly. Clearing browser storage can remove local data.',
  'help.colorsTitle': 'Colors',
  'help.colorsText': 'Choose a built-in theme or select custom primary and secondary colors. The app derives readable surfaces, text, borders, and action colors.',
  'help.fullHelp': 'Open the complete help file', 'help.techDocs': 'Open technical documentation',

  'type.Protein': 'Protein', 'type.Carb': 'Carb', 'type.Hot Veggie': 'Hot Veggie', 'type.Cold Veggie': 'Cold Veggie',
  'type.Hot and Cold Veggie': 'Hot and Cold Veggie', 'type.Style': 'Style', 'type.Dressing': 'Dressing',
  'type.Dressing Ingredient': 'Dressing Ingredient', 'type.Weekly Essential': 'Weekly Essential',
};

const es = {
  'common.cancel': 'Cancelar', 'common.confirm': 'Confirmar', 'common.close': 'Cerrar', 'common.back': 'Volver',
  'common.edit': 'Editar', 'common.none': 'Ninguno',

  'app.name': 'Planificador de comidas', 'app.tagline': 'Sin conexión · guardado en este dispositivo',
  'menu.open': 'Abrir menú', 'menu.close': 'Cerrar menú', 'lang.change': 'Cambiar idioma',
  'menu.theme': 'Tema', 'menu.language': 'Idioma: Español', 'menu.dataTitle': 'Datos y copias de seguridad',
  'menu.restore': 'Restaurar datos desde una copia', 'menu.download': 'Descargar copia de seguridad',
  'menu.downloadUnreadable': 'Descargar datos ilegibles', 'menu.install': 'Instalar app',
  'menu.help': 'Ayuda y documentación', 'menu.clearWeek': 'Borrar el plan de comidas de esta semana…',
  'menu.wipeData': 'Eliminar ingredientes y datos de despensa…',

  'title.week': 'Plan semanal', 'title.plan': 'Comidas de esta semana', 'title.pantry': 'Despensa',
  'title.shop': 'Compras', 'title.ings': 'Ingredientes', 'title.help': 'Ayuda',
  'nav.planner': 'Plan', 'nav.meals': 'Comidas', 'nav.pantry': 'Despensa', 'nav.shopping': 'Compras',
  days: 'Lun|Mar|Mié|Jue|Vie|Sáb|Dom', slots: 'Almuerzo|Cena|Snack',

  'week.title': 'Horario semanal', 'week.restore': 'Restaurar horario predeterminado',
  'week.help': 'Desactiva las comidas para eventos o cuando comas fuera. Los horarios activos definen la meta semanal.',
  'week.active.one': '{n} porción activa', 'week.active.other': '{n} porciones activas',
  'week.planned': 'Asignadas a comidas: {n} · comidas abiertas: {meals}',
  'week.distribute': 'Distribuir porciones', 'week.distributed': 'Porciones activas distribuidas entre las comidas abiertas',
  'week.restored': 'Horario predeterminado restaurado',

  'meals.title': 'Comidas de esta semana', 'meals.add': '+ Comida', 'meals.fallback': 'Comida {n}',
  'meals.servings.one': '{n} porción', 'meals.servings.other': '{n} porciones',
  'meals.cooked': '✓ Cocinada', 'meals.notCounted': 'no se cuenta',
  'meals.protein': 'Proteína', 'meals.carb': 'Carbohidrato', 'meals.style': 'Estilo',
  'meals.noneOfType': 'Aún no hay ingredientes de tipo {type}', 'meals.nothingToChoose': 'Aún no hay nada para elegir',
  'meals.name': 'Nombre de la comida', 'meals.servingsLabel': 'Porciones', 'meals.decrease': 'Reducir porciones',
  'meals.increase': 'Aumentar porciones', 'meals.portions': 'porciones',
  'meals.dressings': 'Aderezos', 'meals.cold': 'Vegetales fríos', 'meals.hot': 'Vegetales calientes',
  'meals.updateRecipe': 'Actualizar receta guardada', 'meals.saveRecipe': 'Guardar como receta', 'meals.more': 'Más acciones',
  'meals.autoName': 'Usar nombre automático', 'meals.duplicate': 'Duplicar comida',
  'meals.saveAsNew': 'Guardar como receta nueva', 'meals.markNotCooked': 'Marcar como no cocinada',
  'meals.remove': 'Quitar de esta semana', 'meals.empty': 'Aún no hay comidas.', 'meals.addFirst': '+ Agrega tu primera comida',
  'meals.recipeSaved': 'Receta guardada', 'meals.recipeUpdated': 'Receta actualizada', 'meals.duplicated': 'Comida duplicada',
  'meals.uncookTitle': '¿Marcar esta comida como no cocinada?',
  'meals.uncookText': 'Volverá a contar para las compras. Lo que ya se descontó de la despensa no se restaura.',
  'meals.removeTitle': '¿Quitar esta comida del plan semanal?',
  'meals.removeText': 'La receta guardada y la información de ingredientes seguirán disponibles.',
  'meals.removed': 'Comida quitada de esta semana', 'meals.removeAction': 'Quitar de la semana',

  'add.title': 'Agregar comida', 'add.saved': '★ Elegir una receta guardada',
  'add.savedHelp': 'Agrega a esta semana una receta favorita, reciente o similar',
  'add.scratch': '＋ Empezar desde cero', 'add.scratchHelp': 'Crea una comida nueva para esta semana',

  'saved.title': 'Recetas guardadas', 'saved.search': 'Buscar recetas o ingredientes',
  'saved.f.All': 'Todas', 'saved.f.Favorites': 'Favoritas', 'saved.f.Recent': 'Recientes',
  'saved.f.Protein': 'Proteína', 'saved.f.Carb': 'Carbohidrato', 'saved.f.Style': 'Estilo', 'saved.f.Ingredient': 'Ingrediente',
  'saved.favorite': 'Favorita', 'saved.use': 'Agregar a esta semana', 'saved.delete': 'Eliminar receta guardada',
  'saved.selected': '{n}/{total} seleccionados', 'saved.empty': 'No hay recetas guardadas que coincidan.',
  'saved.added': 'Receta agregada a esta semana', 'saved.deleteTitle': '¿Eliminar esta receta guardada?',
  'saved.deleteText': 'Las comidas ya agregadas a esta semana se mantendrán.', 'saved.deleteAction': 'Eliminar receta guardada',
  'saved.deleted': 'Receta guardada eliminada',

  'pantry.title': 'Despensa', 'pantry.manage': 'Ingredientes', 'pantry.cook': 'Cocinar y actualizar despensa',
  'pantry.search': 'Buscar en la despensa', 'pantry.package': 'paquete', 'pantry.noPackage': 'sin paquete configurado',
  'pantry.less': 'Quitar {name} de la despensa', 'pantry.more': 'Agregar {name} a la despensa',
  'pantry.quantity': 'Cantidad de {name} en la despensa', 'pantry.noMatch': 'Ningún ingrediente de la despensa coincide con la búsqueda.',
  'pantry.empty': 'Aún no hay ingredientes. Toca Ingredientes para agregar.',
  'cook.none': 'No hay comidas por cocinar esta semana', 'cook.title': '¿Descontar los ingredientes usados de la despensa?',
  'cook.text.one': 'Se reducirá el inventario de la despensa para {n} comida y se marcará como cocinada.',
  'cook.text.other': 'Se reducirá el inventario de la despensa para {n} comidas y se marcarán como cocinadas.',
  'cook.action': 'Cocinar y actualizar despensa', 'cook.done': 'Despensa actualizada con las comidas cocinadas',

  'shop.title': 'Lista de compras', 'sort.label': 'Ordenar:', 'sort.category': 'Categoría', 'sort.name': 'Nombre',
  'sort.needed': 'Aún necesario', 'sort.type': 'Tipo',
  'shop.defaults': 'Básicos semanales', 'shop.defaultsHelp': 'Ingredientes recurrentes que se suman a la lista de compras.',
  'shop.addDefault': '+ Básico semanal', 'shop.receive': 'Agregar compras marcadas a la despensa',
  'shop.copy': 'Copiar lista de compras', 'shop.uncheck': 'Desmarcar todo',
  'shop.empty': 'No se necesita nada por ahora.', 'shop.inCart': 'En el carrito',
  'shop.left': 'sobran {qty} {unit}', 'shop.noPackage': 'Sin paquete configurado',
  'shop.src.meals': 'Comidas', 'shop.src.essential': 'Básico semanal',
  'shop.copyNothing': 'No hay nada que copiar', 'shop.copied': 'Lista de compras copiada',
  'shop.copyManual': 'Copia esta lista de compras', 'shop.copyUnavailable': 'No se pudo acceder al portapapeles',
  'shop.checkFirst': 'Primero marca los artículos comprados', 'shop.received': 'Compras marcadas agregadas a la despensa',

  'essential.title': 'Agregar básico semanal', 'essential.nameLabel': 'Nombre del artículo', 'essential.placeholder': 'Ejemplo: Leche',
  'essential.save': 'Agregar a compras', 'essential.empty': 'Aún no hay básicos semanales.',
  'essential.qtyFor': 'Cantidad de {name}', 'essential.remove': 'Quitar {name}',
  'essential.removeTitle': '¿Quitar este básico semanal?',
  'essential.removeText': '{name} ya no se agregará a la lista de compras.',
  'essential.removeAction': 'Quitar básico', 'essential.removed': 'Básico semanal quitado',
  'essential.errEmpty': 'Escribe el nombre del artículo', 'essential.exists': 'Ya es un básico semanal. Quedó activado.',
  'essential.added': 'Básico semanal agregado a la lista de compras',

  'ings.title': 'Ingredientes', 'ings.add': '+ Ingrediente', 'ings.search': 'Buscar ingredientes',
  'ings.allTypes': 'Todos', 'ings.perServing': '/ porción', 'ings.noMatch': 'No se encontraron ingredientes.',
  'ings.empty': 'Aún no hay ingredientes. Toca + Ingrediente para agregar uno.',
  'ing.new': 'Nuevo ingrediente', 'ing.edit': 'Editar ingrediente', 'ing.name': 'Nombre', 'ing.type': 'Tipo de ingrediente',
  'ing.amount': 'Cantidad necesaria por porción', 'ing.unit': 'Unidad', 'ing.customUnit': 'Unidad personalizada',
  'ing.parent': 'Aderezo principal', 'ing.packages': 'Tamaños de paquetes de compra', 'ing.addPackage': '+ Tamaño de paquete',
  'ing.packageLabel': 'Nombre del paquete', 'ing.packageQty': 'Cantidad', 'ing.removePackage': 'Eliminar paquete',
  'ing.notes': 'Notas', 'ing.save': 'Guardar ingrediente', 'ing.delete': 'Eliminar…', 'ing.deleteAria': 'Eliminar {name}',
  'ing.errEmpty': 'Escribe el nombre del ingrediente', 'ing.errDuplicate': 'Ya existe un ingrediente llamado “{name}”',
  'ing.errMissing': 'Ese ingrediente ya no existe', 'ing.saved': 'Ingrediente guardado',
  'ing.deleteTitle': '¿Eliminar este ingrediente?',
  'ing.deleteText.one': '{name} se eliminará. 1 comida planificada o guardada lo usa.',
  'ing.deleteText.other': '{name} se eliminará. {n} comidas planificadas o guardadas lo usan.',
  'ing.deleteAction': 'Eliminar ingrediente', 'ing.deleted': 'Ingrediente eliminado',

  'clear.title': '¿Borrar todas las comidas de esta semana?',
  'clear.text': 'Las recetas guardadas, los ingredientes, la despensa y los ajustes semanales se mantendrán.',
  'clear.action': 'Borrar plan semanal', 'clear.done': 'Plan de comidas semanal borrado',
  'wipe.title': '¿Eliminar todos los ingredientes y la despensa?',
  'wipe.text': 'Esto elimina las definiciones de ingredientes, los tamaños de paquete, las cantidades de la despensa y los básicos semanales. Descarga una copia antes si la necesitas.',
  'wipe.action': 'Eliminar ingredientes y despensa', 'wipe.done': 'Ingredientes y despensa eliminados',

  'theme.title': 'Tema', 'theme.intro': 'Elige un tema o crea una combinación personalizada.',
  'theme.presets': 'Temas predefinidos', 'theme.custom': 'Tema personalizado', 'theme.main': 'Color principal',
  'theme.accent': 'Color de acento', 'theme.light': 'Usar como tema claro', 'theme.dark': 'Usar como tema oscuro',
  'theme.preview': 'Vista previa', 'theme.readable': 'Texto legible', 'theme.example': 'Botón de ejemplo',
  'theme.accessibility': 'Detalles de accesibilidad', 'theme.selected': 'Tema {name} seleccionado',
  'theme.customApplied': 'Tema personalizado aplicado', 'theme.contrast': 'Comprobación de contraste',
  'theme.primary': 'Principal: {ratio}:1', 'theme.secondary': 'Secundario: {ratio}:1',
  'theme.auto': 'Los colores del texto se eligen automáticamente.',
  'theme.name.sunset': 'Atardecer', 'theme.name.espresso': 'Espresso', 'theme.name.sage': 'Salvia',
  'theme.name.ocean': 'Océano', 'theme.name.berry': 'Frutos rojos', 'theme.name.slate': 'Pizarra',

  'backup.title': '¿Restaurar esta copia?', 'backup.intro': 'Revisa la copia antes de reemplazar los datos de este dispositivo.',
  'backup.restoreBtn': 'Restaurar esta copia', 'backup.date': 'Fecha de la copia', 'backup.unknownDate': 'Fecha no disponible',
  'backup.ingredients': 'Ingredientes', 'backup.recipes': 'Recetas guardadas', 'backup.meals': 'Comidas en el plan semanal',
  'backup.essentials': 'Básicos semanales',
  'backup.older': 'Se detectó una copia antigua de MealPrep. Se actualizará al restaurar.',
  'backup.invalid': 'Este archivo no es una copia válida de MealPrep. Tus datos actuales no se modificaron.',
  'backup.restored': 'Datos de MealPrep restaurados correctamente',
  'backup.restoreFailed': 'No se pudo restaurar la copia. Se conservaron tus datos actuales.',
  'backup.downloaded': 'Copia de seguridad descargada',
  'data.unreadable': 'No se pudieron leer los datos guardados. Se conservó una copia. Abre el menú para descargarla.',
  'data.saveFailed': 'No se pudo guardar en este dispositivo. Descarga una copia ahora.',

  'help.title': 'Ayuda', 'help.quickTitle': 'Inicio rápido',
  'help.quick1': 'En Despensa, toca Ingredientes y agrega lo que compras y cocinas, con los tamaños de paquete.',
  'help.quick2': 'En Plan, desactiva las comidas que no harás. Los horarios activos definen la meta semanal de porciones.',
  'help.quick3': 'En Comidas, agrega comidas y elige ingredientes y porciones.',
  'help.quick4': 'En Compras, revisa lo que falta. Marca los artículos al comprarlos y agrégalos a la despensa.',
  'help.quick5': 'Después de cocinar, toca Cocinar y actualizar despensa.',
  'help.installTitle': 'Instalar en Android',
  'help.installText': 'Aloja esta carpeta en HTTPS, ábrela en Chrome o Edge y elige Instalar app. Tras la primera carga correcta, la app funciona sin conexión.',
  'help.dataTitle': 'Datos y copias de seguridad',
  'help.dataText': 'Los datos se guardan localmente en este navegador. Descarga copias de seguridad con regularidad. Borrar los datos del navegador puede eliminar los datos locales.',
  'help.colorsTitle': 'Colores',
  'help.colorsText': 'Elige un tema integrado o define colores principal y secundario personalizados. La app calcula superficies, texto, bordes y colores de acción legibles.',
  'help.fullHelp': 'Abrir el archivo de ayuda completo', 'help.techDocs': 'Abrir la documentación técnica',

  'type.Protein': 'Proteína', 'type.Carb': 'Carbohidrato', 'type.Hot Veggie': 'Vegetal caliente', 'type.Cold Veggie': 'Vegetal frío',
  'type.Hot and Cold Veggie': 'Vegetal caliente y frío', 'type.Style': 'Estilo', 'type.Dressing': 'Aderezo',
  'type.Dressing Ingredient': 'Ingrediente de aderezo', 'type.Weekly Essential': 'Básico semanal',
};

const DICT = { en, es };
let lang = 'en';

export function setLang(l) {
  lang = l === 'es' ? 'es' : 'en';
  document.documentElement.lang = lang;
}

export function t(key, params) {
  const s = DICT[lang][key] ?? en[key];
  if (s == null) return key;
  return params ? s.replace(/\{(\w+)\}/g, (_, k) => params[k] ?? '') : s;
}

export const tn = (key, n, params) => t(`${key}.${n === 1 ? 'one' : 'other'}`, { n, ...params });
export const tl = (key) => t(key).split('|');

export function typeLabel(type) {
  const k = 'type.' + type;
  const v = t(k);
  return v === k ? type : v;
}

/** Fills every element tagged with data-i18n, data-i18n-placeholder or data-i18n-aria. */
export function applyStatic(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => { el.placeholder = t(el.dataset.i18nPlaceholder); });
  root.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
}
