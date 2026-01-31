window.onload = function() {
    const config = {
        type: Phaser.AUTO,
        scale: {
            mode: Phaser.Scale.FIT,
            autoCenter: Phaser.Scale.CENTER_BOTH,
            width: 800,
            height: 600
        },
        backgroundColor: '#050505',
        parent: 'game-container',
        scene: { preload: preload, create: create }
    };

    const game = new Phaser.Game(config);
    const symbols = ['🍒', '🍋', '🔔', '7️⃣', '💎', '🌟', '🃏'];
    const betLevels = [0.20, 0.50, 1.00, 2.00, 5.00, 10.00, 20.00];
    const payTable = {
        '💎': { three: 100, two: 50 }, '7️⃣': { three: 50, two: 25 }, 
        '🔔': { three: 20, two: 5 }, '🍋': { three: 10, two: 2 }, '🍒': { three: 5, two: 1 }
    };

    let currentBetIndex = 0; let balance = 1000.00; let jackpotPool = 5000.00;
    let freeSpinsRemaining = 0; let isFreeSpinMode = false; let isSpinning = false; 
    let speedMode = 1; let autoPlayRemaining = 0; let isInputLocked = false; let lastWin = 0;
    const autoOptions = [10, 20, 50, 100, 0];

    function preload() { 
        this.load.crossOrigin = 'anonymous'; 
        this.load.image('casinoBG', 'assets/casino.jpeg');
    }

    function create() {
        const scene = this;
        this.add.image(400, 300, 'casinoBG').setDisplaySize(800, 600).setAlpha(0.5); 

        // UI Panels
        let uiBox = this.add.graphics().fillStyle(0x000000, 0.85);
        uiBox.fillRect(215, 130, 370, 320); 
        uiBox.fillRect(0, 520, 800, 80);    

        this.add.text(280, 20, 'NEON RUSH PRO', { fontSize: '48px', fill: '#0ff', fontStyle: 'bold', stroke: '#000', strokeThickness: 6 });

        // Displays
        let balDisplay = this.add.text(20, 535, `BALANCE\nR ${balance.toFixed(2)}`, { fontSize: '18px', fill: '#fff', fontStyle: 'bold' });
        let jackDisplay = this.add.text(20, 565, `JACKPOT\nR ${jackpotPool.toFixed(2)}`, { fontSize: '16px', fill: '#f0f', fontStyle: 'bold' });
        
        // Mobile Clock
        let timeText = this.add.text(730, 10, '', { fontSize: '14px', fill: '#aaa' });
        scene.time.addEvent({ delay: 1000, loop: true, callback: () => {
            let d = new Date();
            timeText.setText(d.getHours() + ":" + String(d.getMinutes()).padStart(2, '0'));
        }});

        // Full Screen Toggle
        this.add.text(10, 10, '⛶', { fontSize: '30px', fill: '#fff' }).setInteractive({ useHandCursor: true })
            .on('pointerdown', () => { if (this.scale.isFullscreen) this.scale.stopFullscreen(); else this.scale.startFullscreen(); });

        let activeMenu = null;
        const lockInputs = (ms = 300) => { isInputLocked = true; scene.time.delayedCall(ms, () => { isInputLocked = false; }); };
        const closeMenu = () => { if (activeMenu) { activeMenu.destroy(); activeMenu = null; } };

        const createDropdown = (x, y, options, callback, prefix = "") => {
            if (isInputLocked || isSpinning) return;
            lockInputs(); closeMenu();
            let menu = scene.add.container(x, y);
            let bg = scene.add.graphics().fillStyle(0x222222, 0.95).lineStyle(2, 0x00ffff);
            bg.fillRect(-60, -options.length * 40, 120, options.length * 40);
            bg.strokeRect(-60, -options.length * 40, 120, options.length * 40);
            menu.add(bg);
            options.forEach((opt, i) => {
                let label = opt === 0 ? "STOP" : `${prefix}${opt}`;
                let item = scene.add.text(0, -(i + 1) * 35, label, { fontSize: '16px', fill: '#fff' }).setOrigin(0.5).setInteractive({ useHandCursor: true });
                item.on('pointerdown', () => { callback(opt); closeMenu(); lockInputs(); });
                menu.add(item);
            });
            activeMenu = menu;
        };

        // UI Buttons
        let betBtn = this.add.text(250, 542, `BET: R${betLevels[currentBetIndex].toFixed(2)}`, { fontSize: '14px', fill: '#fb0', backgroundColor: '#333', padding: 8, fontStyle: 'bold' })
            .setInteractive({ useHandCursor: true }).on('pointerdown', () => createDropdown(300, 540, betLevels, (val) => {
                currentBetIndex = betLevels.indexOf(val);
                betBtn.setText(`BET: R${val.toFixed(2)}`);
            }, "R"));

        let speedBtn = this.add.text(370, 542, `SPEED: MED`, { fontSize: '14px', fill: '#fff', backgroundColor: '#9C27B0', padding: 8, fontStyle: 'bold' })
            .setInteractive({ useHandCursor: true }).on('pointerdown', () => {
                speedMode = (speedMode + 1) % 3;
                speedBtn.setText(`SPEED: ${['SLOW', 'MED', 'FAST'][speedMode]}`);
                lockInputs();
            });

        let autoBtn = this.add.text(480, 542, 'AUTO PLAY', { fontSize: '14px', fill: '#fff', backgroundColor: '#00BCD4', padding: 8, fontStyle: 'bold' })
            .setInteractive({ useHandCursor: true }).on('pointerdown', () => createDropdown(530, 540, autoOptions, (val) => {
                autoPlayRemaining = val;
                autoBtn.setText(val > 0 ? `AUTO: ${val}` : 'AUTO PLAY');
                if (val > 0 && !isSpinning) triggerSpin();
            }));

        let gambleBtn = this.add.text(590, 542, 'GAMBLE', { fontSize: '14px', fill: '#fff', backgroundColor: '#444', padding: 8, fontStyle: 'bold' })
            .setInteractive({ useHandCursor: true }).setAlpha(0.3);

        this.reels = [];
        for (let i = 0; i < 3; i++) {
            let reel = this.add.container(265 + (i * 110), 160);
            this.reels.push(reel);
            for (let j = 0; j < 3; j++) {
                let sym = this.add.text(0, j * 105, symbols[Math.floor(Math.random()*7)], { fontSize: '72px', stroke: '#000', strokeThickness: 2 });
                reel.add(sym);
            }
        }

        const triggerSpin = () => {
            closeMenu();
            if (isSpinning || isInputLocked) return;
            gambleBtn.setAlpha(0.3).setBackgroundColor('#444').off('pointerdown');
            
            if (!isFreeSpinMode) {
                if (balance < betLevels[currentBetIndex]) { autoPlayRemaining = 0; autoBtn.setText('AUTO PLAY'); return; }
                balance -= betLevels[currentBetIndex];
                jackpotPool += betLevels[currentBetIndex] * 0.05;
            } else { freeSpinsRemaining--; }

            isSpinning = true;
            balDisplay.setText(`BALANCE\nR ${balance.toFixed(2)}`);
            jackDisplay.setText(`JACKPOT\nR ${jackpotPool.toFixed(2)}`);

            let duration = speedMode === 0 ? 350 : (speedMode === 1 ? 180 : 50);
            scene.reels.forEach((reel, index) => {
                scene.tweens.add({ targets: reel, y: "+=150", duration: duration + (speedMode === 2 ? 0 : index * 100), ease: speedMode === 2 ? 'Linear' : 'Back.easeOut',
                    onComplete: () => { 
                        reel.list.forEach(txt => txt.setText(symbols[Math.floor(Math.random() * symbols.length)])); 
                        reel.y = 160;
                        if (index === 2) { isSpinning = false; checkWin(scene, balDisplay, jackDisplay, triggerSpin, autoBtn, gambleBtn); }
                    }
                });
            });
        };

        this.add.circle(740, 560, 35, 0x4CAF50).setInteractive({useHandCursor:true}).on('pointerdown', triggerSpin);
        this.add.text(715, 550, 'SPIN', { fontSize: '18px', fill: '#000', fontStyle: 'bold' });

        const startGamble = () => {
            if (lastWin <= 0) return;
            gambleBtn.setAlpha(0.3).setBackgroundColor('#444').off('pointerdown');
            let overlay = scene.add.graphics().fillStyle(0x000000, 0.95).fillRect(0,0,800,600);
            let txt = scene.add.text(400, 200, `GAMBLE R${lastWin.toFixed(2)}\nRED or BLACK?`, { fontSize: '40px', align: 'center', fontStyle: 'bold' }).setOrigin(0.5);
            const exit = () => { overlay.destroy(); txt.destroy(); rB.destroy(); bB.destroy(); cB.destroy(); balDisplay.setText(`BALANCE\nR ${balance.toFixed(2)}`); };
            const pick = (color) => {
                if (Math.random() > 0.5) {
                    balance += lastWin; lastWin *= 2; txt.setText(`WIN! NEW TOTAL: R${lastWin.toFixed(2)}`);
                    balDisplay.setText(`BALANCE\nR ${balance.toFixed(2)}`); scene.cameras.main.flash(200, 0, 255, 0);
                } else {
                    balance -= lastWin; lastWin = 0; balDisplay.setText(`BALANCE\nR ${balance.toFixed(2)}`);
                    txt.setText("YOU LOST!"); scene.time.delayedCall(1000, exit);
                }
            };
            let rB = scene.add.text(300, 400, 'RED', { backgroundColor: '#f00', padding: 20, fontSize: '24px' }).setInteractive({useHandCursor:true}).on('pointerdown', () => pick('red'));
            let bB = scene.add.text(500, 400, 'BLACK', { backgroundColor: '#111', padding: 20, fontSize: '24px' }).setInteractive({useHandCursor:true}).on('pointerdown', () => pick('black'));
            let cB = scene.add.text(400, 500, 'COLLECT', { backgroundColor: '#333', padding: 10, fontSize: '20px' }).setOrigin(0.5).setInteractive({useHandCursor:true}).on('pointerdown', exit);
        };

        function checkWin(scene, balDisplay, jackDisplay, triggerSpin, autoBtn, gambleBtn) {
            let totalWin = 0; let scCount = 0; let svCount = 0; let winningSymbols = [];
            const paylines = [[0,0,0], [1,1,1], [2,2,2], [0,1,2], [2,1,0], [0,1,0], [2,1,2]];

            paylines.forEach(line => {
                let s1 = scene.reels[0].list[line[0]], s2 = scene.reels[1].list[line[1]], s3 = scene.reels[2].list[line[2]];
                let group = [s1, s2, s3];
                let firstFruit = group.find(s => s.text !== '🃏' && s.text !== '🌟');
                if (!firstFruit) return;
                let type = firstFruit.text;
                let isM3 = group.every(s => s.text === type || s.text === '🃏');
                let isM2 = (s1.text === type || s1.text === '🃏') && (s2.text === type || s2.text === '🃏');
                let mult = isM3 ? payTable[type].three : (isM2 ? payTable[type].two : 0);
                if (mult > 0) {
                    totalWin += (betLevels[currentBetIndex] * (isFreeSpinMode ? mult * 3 : mult));
                    group.forEach(s => { if(s.text === type || s.text === '🃏') winningSymbols.push(s); });
                }
            });

            scene.reels.forEach(r => r.list.forEach(s => { if (s.text === '🌟') scCount++; if (s.text === '7️⃣') svCount++; }));

            if (scCount >= 3) {
                let added = isFreeSpinMode ? 5 : 6;
                freeSpinsRemaining += added; isFreeSpinMode = true;
                scene.cameras.main.flash(500, 0, 255, 255);
            }
            if (svCount >= 5) {
                balance += jackpotPool; jackpotPool = 5000;
                scene.cameras.main.shake(1000, 0.02);
            }

            if (totalWin > 0) {
                lastWin = totalWin; balance += totalWin; balDisplay.setText(`BALANCE\nR ${balance.toFixed(2)}`);
                let winRatio = totalWin / betLevels[currentBetIndex];
                let winText = "WIN", winColor = "#ffff00";
                if (winRatio >= 50) { winText = "MEGA WIN!"; winColor = "#f0f"; spawnFountain(scene); }
                else if (winRatio >= 20) { winText = "SUPER WIN!"; winColor = "#0ff"; spawnFountain(scene); }
                else if (winRatio >= 10) { winText = "BIG WIN!"; winColor = "#0f0"; }

                if (!autoPlayRemaining && !isFreeSpinMode) {
                    gambleBtn.setAlpha(1).setBackgroundColor('#F44336').on('pointerdown', startGamble);
                }

                winningSymbols.forEach(s => { s.setTint(0x00ffff); scene.tweens.add({ targets: s, scale: 1.25, duration: 200, yoyo: true }); });
                let winPop = scene.add.text(400, 300, `${winText}\nR${totalWin.toFixed(2)}`, { fontSize: '64px', fill: winColor, fontStyle: 'bold', align: 'center', stroke: '#000', strokeThickness: 8 }).setOrigin(0.5);
                scene.time.delayedCall(1500, () => { 
                    winPop.destroy(); winningSymbols.forEach(s => { s.clearTint(); s.setScale(1); });
                    handleNext(scene, triggerSpin, autoBtn);
                });
            } else { handleNext(scene, triggerSpin, autoBtn); }
        }

        function handleNext(scene, triggerSpin, autoBtn) {
            if (isFreeSpinMode && freeSpinsRemaining > 0) scene.time.delayedCall(600, triggerSpin);
            else if (autoPlayRemaining > 0) { autoPlayRemaining--; autoBtn.setText(`AUTO: ${autoPlayRemaining}`); scene.time.delayedCall(600, triggerSpin); }
        }

        function spawnFountain(scene) {
            for (let i = 0; i < 40; i++) {
                let p = scene.add.text(Math.random()*800, 600, Math.random()>0.5?'💎':'7️⃣', {fontSize:'24px'});
                scene.tweens.add({ targets: p, y: -100, angle: 360, duration: 1500, onComplete: () => p.destroy() });
            }
        }
    }
};
