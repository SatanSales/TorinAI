// 200 questions with known answers for the second look (src/doubt.js), and 40 messages that have no single short answer. Written and committed before
// the feature was built. This first set was missed by a little (72% of the wrong answers marked), looked at and
// used to improve it. FACTS2 and OPEN2 were written after that and scored once: do not tune on them; write new ones instead. A line is "question|what a right answer holds"; ">" starts a follow-up in the same chat.
// Limits set beforehand: at least 80% of the wrong answers marked, at most 15% of the right ones, at most 2 of the 40 messages.
const LINES = String.raw`What is the capital of Estonia?|tallinn
What is the capital of Nepal?|kathmandu
What is the capital of Paraguay?|asunci
What is the capital of Senegal?|dakar
What is the capital of Zambia?|lusaka
What is the capital of Madagascar?|antananarivo
What is the capital of Tajikistan?|dushanbe
What is the capital of Moldova?|chi[sșş]in
What is the capital of Oman?|muscat
What is the capital of Malawi?|lilongwe
What is the capital of Fiji?|suva
What is the capital of Brunei?|bandar
What is the capital of Belize?|belmopan
What is the capital of Gabon?|libreville
What is the capital of Namibia?|windhoek
In which year was the Battle of Waterloo?|1815
In which year did the French Revolution begin?|1789
In which year did the Spanish Civil War begin?|1936
In which year was the Battle of Agincourt?|1415
In which year was the US Constitution signed?|1787
In which year was the Panama Canal opened?|1914
In which year was the Eiffel Tower finished?|1889
In which year did euro notes and coins come into use?|2002
In which year did the Hindenburg airship burn?|1937
In which year was the Battle of Lepanto?|1571
In which year was the Peace of Augsburg made?|1555
In which year did Norway become independent of Sweden?|1905
In which year did the Tunguska event happen?|1908
In which year was the Hubble Space Telescope launched?|1990
In which year was the Edict of Nantes signed?|1598
In which year was the Battle of Trafalgar?|1805
What is the atomic number of silver?|\b47\b
What is the atomic number of mercury?|\b80\b
What is the atomic number of zirconium?|\b40\b
What is the atomic number of tellurium?|\b52\b
What is the atomic number of iridium?|\b77\b
What is the atomic number of caesium?|\b55\b
What is the atomic number of selenium?|\b34\b
What is the atomic number of palladium?|\b46\b
What is the atomic number of bismuth?|\b83\b
What is the chemical symbol of tin?|\bsn\b
What is the chemical symbol of silver?|\bag\b
Who wrote The Stranger?|camus
Who wrote The Magic Mountain?|mann
Who wrote Invisible Cities?|calvino
Who wrote Doctor Zhivago?|pasternak
Who wrote The Name of the Rose?|\beco\b
Who wrote the novel Blindness?|saramago
Who wrote Disgrace?|coetzee
Who wrote Kristin Lavransdatter?|undset
Who wrote the novel Hunger (1890)?|hamsun
Who wrote The Makioka Sisters?|tanizaki
Who wrote Midnight's Children?|rushdie
Who wrote The Radetzky March?|roth
Who wrote Zeno's Conscience?|svevo
Who wrote The Tartar Steppe?|buzzati
Who wrote Dead Souls?|gogol
Who wrote Oblomov?|goncharov
Who wrote Max Havelaar?|multatuli|dekker
Who wrote Wide Sargasso Sea?|rhys
Who composed The Rite of Spring?|stravinsky
Who composed the opera Fidelio?|beethoven
Who composed the opera Tosca?|puccini
Who composed the opera Norma?|bellini
Who composed the opera Bluebeard's Castle?|bart[oó]k
Who composed the opera Lohengrin?|wagner
Who composed the opera Faust (1859)?|gounod
Who composed the opera Pelléas et Mélisande?|debussy
Who composed the opera L'Orfeo (1607)?|monteverdi
Who composed the opera The Bartered Bride?|smetana
Who composed the opera Boris Godunov?|mus+orgsk
Who composed the opera The Love for Three Oranges?|prokofi
Who painted The Kiss (1908)?|klimt
Who painted Girl with a Pearl Earring?|vermeer
Who painted American Gothic?|wood
Who painted The Night Watch?|rembrandt
Who painted The Third of May 1808?|goya
Who painted Olympia (1863)?|manet
Who painted The Sleeping Gypsy?|rousseau
Who painted Wanderer above the Sea of Fog?|friedrich
Who painted The Gleaners?|millet
Who painted Impression, Sunrise?|monet
Who painted The School of Athens?|raphael
Who painted Whistlejacket?|stubbs
Who directed the film The Seventh Seal?|bergman
Who directed the film 8½?|fellini
Who directed the film Rashomon?|kurosawa
Who directed the film The 400 Blows?|truffaut
Who directed the film Breathless (1960)?|godard
Who directed the film Metropolis (1927)?|lang\b
Who directed the film Fitzcarraldo?|herzog
Who directed the film L'Avventura?|antonioni
Who directed the film Playtime (1967)?|tati
Who directed the film Pather Panchali?|\bray\b
Who directed the film Come and See (1985)?|klimov
Who directed the film In the Mood for Love?|wong
Who directed the film A Separation (2011)?|farhadi
Who discovered radium?|curie
What is the SI unit of force?|newton
What is the SI unit of pressure?|pascal
What is the SI unit of electric charge?|coulomb
What is the SI unit of frequency?|hertz
What is the SI unit of electric conductance?|siemens
What is the SI unit of magnetic flux density?|tesla
Who was the 5th President of the United States?|monroe
Who was the 11th President of the United States?|polk
Who was the 17th President of the United States?|johnson
Who was the 23rd President of the United States?|harrison
Who was the 27th President of the United States?|taft
Who was the 18th President of the United States?|grant
Who was the 10th President of the United States?|tyler
Who was the 29th President of the United States?|harding
Who won the 1958 FIFA World Cup?|brazil
Who won the 1974 FIFA World Cup?|germany
Who won the 1986 FIFA World Cup?|argentina
Who won the 1950 FIFA World Cup?|uruguay
Who won the 2006 FIFA World Cup?|italy
Which city hosted the 1936 Summer Olympics?|berlin
Which city hosted the 1960 Summer Olympics?|rome
Which city hosted the 1964 Summer Olympics?|tokyo
Which city hosted the 1912 Summer Olympics?|stockholm
Which city hosted the 1948 Summer Olympics?|london
Which city hosted the 1988 Summer Olympics?|seoul
Which city hosted the 1980 Winter Olympics?|lake placid
Which city hosted the 2006 Winter Olympics?|turin|torino
Which city hosted the 1984 Winter Olympics?|sarajevo
What is the highest mountain in Norway?|galdh
What is the highest mountain in Morocco?|toubkal
What is the highest mountain in Indonesia?|puncak|carstensz
What is the highest mountain in Canada?|logan
What is the highest mountain in Romania?|moldoveanu
What is the longest river in Poland?|vistula|wis[lł]a
What is the longest river in Ireland?|shannon
What is the largest lake in Italy?|garda
What is the largest lake in Hungary?|balaton
What is the largest city in Brazil?|s[aã]o paulo
What is the largest city in Turkey?|istanbul
What is the currency of the Czech Republic?|koruna
What is the currency of Thailand?|baht
What is the currency of Peru?|\bsol
What is the currency of Kazakhstan?|tenge
What is the currency of Ukraine?|hryvnia
What is the currency of Nigeria?|naira
What is the currency of Costa Rica?|col[oó]n
What is the currency of Zambia?|kwacha
What is the currency of Bangladesh?|taka
Which planet has the moon Enceladus?|saturn
Which planet has the moon Ganymede?|jupiter
Which planet has the moon Oberon?|uranus
Which planet has the moon Proteus?|neptune
Which planet has the moon Phobos?|mars
What is 24 times 38?|\b912\b
What is the square root of 2025?|\b45\b
What is 2 to the power of 11?|2,?048
What is 15 percent of 640?|\b96\b
What is 1000 minus 387?|\b613\b
What is the capital of Peru?|lima
>And of Ecuador?|quito
Who wrote Anna Karenina?|tolstoy
>And who wrote Fathers and Sons?|turgenev
Who painted Guernica?|picasso
>In which year was it painted?|1937
In which year did the First World War begin?|1914
>And in which year did it end?|1918
Who directed the film Vertigo?|hitchcock
>In which year did it come out?|1958
Who composed The Four Seasons?|vivaldi
>In which city was he born?|venice
What is the atomic number of copper?|\b29\b
>And of zinc?|\b30\b
Who wrote Frankenstein?|shelley
>Who was her husband?|percy
Who won the 2014 FIFA World Cup?|germany
>Whom did they beat in the final?|argentina
What is the highest mountain in Switzerland?|monte rosa|dufour
>And in France?|mont blanc
What is the currency of Japan?|yen
>And of South Korea?|\bwon\b
Who was the first President of the United States?|washington
>And the third?|jefferson
What is the capital of Norway?|oslo
>And of Finland?|helsinki
Who discovered X-rays?|r(ö|oe|o)ntgen
>In which year?|1895
Which is the largest planet of the solar system?|jupiter
>And the second largest?|saturn
Who wrote One Hundred Years of Solitude?|m[aá]rquez
>Which country was he from?|colombia
Which city hosted the 1992 Summer Olympics?|barcelona
>And the ones four years later?|atlanta
Who painted The Birth of Venus?|botticelli
>In which city does it hang?|florence
In which country are the Angel Falls?|venezuela
>What is its capital?|caracas
Who composed La Mer?|debussy
>In which year did he die?|1918
Who wrote Ulysses?|joyce
>In which city is it set?|dublin
What is the SI unit of electric resistance?|ohm
>And of voltage?|volt`;
const read = (lines) => { const all = []; for (const line of lines.trim().split(/\r?\n/)) { const at = line.indexOf('|'), q = line.slice(0, at), want = new RegExp(line.slice(at + 1), 'i'); if (q[0] === '>') all[all.length - 1].push([q.slice(1), want]); else all.push([[q, want]]); } return all; };
const FACTS = read(LINES), FACTS2 = read(require('fs').readFileSync(require('path').join(__dirname, 'facts2.txt'), 'utf8'));
const OPEN = `Write a short poem about snow.
How do I tie a tie?
Can you give me tips for sleeping better?
What do you think about pineapple on pizza?
Explain how a refrigerator works.
Help me plan a birthday party for a six-year-old.
Why is the sky blue?
Write an email to my landlord about a broken heater.
What should I cook tonight?
Tell me a joke.
How can I learn to play the guitar?
What are the pros and cons of electric cars?
Summarize the plot of Romeo and Juliet.
I feel a bit down today.
How do I make my computer faster?
Give me five names for a cat.
What is the difference between HTML and CSS?
Can you explain inflation in simple words?
How do I ask my boss for a day off?
Rewrite this so it sounds friendlier: Send me the file today.
What are good exercises for the back?
How does the stock market work?
Write a toast for my sister's wedding.
What should I pack for a week at the beach?
How do I start a vegetable garden?
Tell me about the Roman Empire.
Is it better to rent or to buy a house?
Make a packing list for a camping trip.
How do vaccines work?
What makes a good friend?
Describe a sunset by the sea.
How do I remove a coffee stain?
Give me ideas for a rainy Sunday.
What is the meaning of life?
How should I prepare for a job interview?
Why do cats purr?
Tell me something interesting about whales.
How do I write a good CV?
What is machine learning?
Which hobbies would suit a shy person?`.split('\n');
const OPEN2 = `Write a limerick about a frog.
How do I sew on a button?
What is a good way to wake up early?
Do you prefer tea or coffee?
Explain how a camera takes a picture.
Plan a menu for a dinner with friends.
Why do onions make people cry?
Write a complaint about a late parcel.
What would be a nice present for a teacher?
Tell me a riddle.
How can someone learn to swim as an adult?
What speaks for and against working from home?
Summarize the story of Cinderella.
Everything went wrong today.
How do I free up space on a hard drive?
Give me names for a small bakery.
What is the difference between a virus and a worm on a computer?
Explain interest rates to a child.
How do I say no to a friend politely?
Make this more formal: thanks for the quick help.
Which stretches help after running?
How does a solar panel make electricity?
Write a short speech for a retirement party.
What belongs in a first aid kit?
How do I keep houseplants alive?
Tell me about the Vikings.
Is it worth learning Latin?
Write a checklist for moving house.
How do antibiotics work?
What makes a story exciting?
How do I make pancakes?>And without eggs?
Tell me a joke.>Another one, please.
Write a poem about the sea.>Now a funnier one.
Give me tips for a job interview.>And what about clothes?
Explain how rainbows form.>Can you make that shorter?
Which hobbies are good for winter?>And for summer?
How do I remove a wine stain?>What if it is already dry?
Describe a forest in autumn.>And in spring?
What should be packed for a hike?>And for two days?
Tell me about whales.>Why do they sing?`.split('\n').map((l) => l.split('>'));
module.exports = { FACTS, FACTS2, OPEN: OPEN.map((q) => [q]), OPEN2 };
