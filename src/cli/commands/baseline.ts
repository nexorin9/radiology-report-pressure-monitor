/**
 * CLI 基线管理命令
 * 支持查看基线配置、添加/修改检查类型基线
 */

import { Command } from 'commander';
import * as path from 'path';
import * as fs from 'fs';
import { BaselineManager, DEFAULT_BASELINES } from '../../engine/baseline-manager';
import { CheckType } from '../../models/types';

export const baselineCommand = new Command('baseline')
  .description('管理检查类型基线配置')
  .option('-l, --list', '列出所有基线配置', false)
  .option('-s, --show <type>', '显示指定类型的基线配置')
  .option('-a, --add <type>', '添加新的基线配置 (JSON 字符串或文件路径)')
  .option('-u, --update <type>', '更新指定类型的基线配置 (JSON 字符串或文件路径)')
  .option('-r, --remove <type>', '移除指定类型的基线配置')
  .option('-o, --output <path>', '导出基线配置到文件')
  .option('-i, --import <path>', '从文件导入基线配置')
  .action(async (options) => {
    try {
      const baselineManager = new BaselineManager();
      let hasAction = false;

      // 列出所有基线配置
      if (options.list) {
        hasAction = true;
        const baselines = baselineManager.getAllBaselines();

        console.log('\n========== 基线配置列表 ==========\n');
        console.log(`共有 ${baselines.length} 条基线配置:\n`);

        baselines.forEach((baseline, index) => {
          console.log(`--- ${index + 1}. ${baseline.checkType} ---`);
          console.log('环节时长 (分钟):');
          console.log(`  预约: ${baseline.stageDurations.appointment}`);
          console.log(`  报到: ${baseline.stageDurations.checkIn}`);
          console.log(`  检查: ${baseline.stageDurations.examination}`);
          console.log(`  撰报告: ${baseline.stageDurations.reportWriting}`);
          console.log(`  审核: ${baseline.stageDurations.review}`);
          console.log(`  回签: ${baseline.stageDurations.signOff}`);
          console.log('阈值 (分钟):');
          console.log(`  正常上限: ${baseline.thresholds.normal}`);
          console.log(`  关注阈值: ${baseline.thresholds.attention}`);
          console.log(`  警告阈值: ${baseline.thresholds.warning}`);
          console.log(`  告警阈值: ${baseline.thresholds.alert}`);
          console.log('');
        });
      }

      // 显示指定类型的基线配置
      if (options.show) {
        hasAction = true;
        const checkType = options.show;
        const baseline = baselineManager.getBaseline(checkType);

        if (!baseline) {
          console.error(`错误: 未找到检查类型 "${checkType}" 的基线配置`);
          console.log(`\n可用类型: ${baselineManager.getRegisteredTypes().join(', ')}`);
          process.exit(1);
        }

        console.log(`\n========== ${checkType} 基线配置 ==========\n`);
        console.log('环节时长 (分钟):');
        console.log(`  预约 → 报到: ${baseline.stageDurations.appointment}`);
        console.log(`  报到 → 检查: ${baseline.stageDurations.checkIn}`);
        console.log(`  检查时长: ${baseline.stageDurations.examination}`);
        console.log(`  撰报告: ${baseline.stageDurations.reportWriting}`);
        console.log(`  审核: ${baseline.stageDurations.review}`);
        console.log(`  回签: ${baseline.stageDurations.signOff}`);
        console.log(`  总标准时长: ${
          baseline.stageDurations.appointment +
          baseline.stageDurations.checkIn +
          baseline.stageDurations.examination +
          baseline.stageDurations.reportWriting +
          baseline.stageDurations.review +
          baseline.stageDurations.signOff
        } 分钟`);
        console.log('\n阈值配置 (分钟):');
        console.log(`  正常上限: ${baseline.thresholds.normal}`);
        console.log(`  关注阈值: ${baseline.thresholds.attention}`);
        console.log(`  警告阈值: ${baseline.thresholds.warning}`);
        console.log(`  告警阈值: ${baseline.thresholds.alert}`);
        console.log('');
      }

      // 添加新基线配置
      if (options.add) {
        hasAction = true;
        const input = options.add;
        let config;

        // 尝试作为 JSON 字符串解析
        if (input.startsWith('{')) {
          try {
            config = JSON.parse(input);
          } catch {
            console.error('错误: 无效的 JSON 格式');
            process.exit(1);
          }
        } else {
          // 作为文件路径处理
          const filePath = path.resolve(process.cwd(), input);
          if (!fs.existsSync(filePath)) {
            console.error(`错误: 文件不存在: ${filePath}`);
            process.exit(1);
          }
          const fileContent = fs.readFileSync(filePath, 'utf-8');
          try {
            config = JSON.parse(fileContent);
          } catch {
            console.error('错误: 文件内容无效 JSON');
            process.exit(1);
          }
        }

        // 添加配置
        if (!config.checkType) {
          console.error('错误: 配置缺少 checkType 字段');
          process.exit(1);
        }

        baselineManager.setBaseline(config);
        console.log(`已添加基线配置: ${config.checkType}`);

        // 如果指定了输出文件，自动保存
        if (options.output) {
          const outputPath = path.resolve(process.cwd(), options.output);
          if (baselineManager.saveToFile(outputPath)) {
            console.log(`已保存到: ${outputPath}`);
          }
        }
      }

      // 更新基线配置
      if (options.update) {
        hasAction = true;
        const checkType = options.update;
        const existing = baselineManager.getBaseline(checkType);

        if (!existing) {
          console.error(`错误: 未找到检查类型 "${checkType}" 的基线配置`);
          process.exit(1);
        }

        const input = options.update;
        let config;

        if (input.startsWith('{')) {
          try {
            config = JSON.parse(input);
          } catch {
            console.error('错误: 无效的 JSON 格式');
            process.exit(1);
          }
        } else {
          const filePath = path.resolve(process.cwd(), input);
          if (!fs.existsSync(filePath)) {
            console.error(`错误: 文件不存在: ${filePath}`);
            process.exit(1);
          }
          const fileContent = fs.readFileSync(filePath, 'utf-8');
          try {
            config = JSON.parse(fileContent);
          } catch {
            console.error('错误: 文件内容无效 JSON');
            process.exit(1);
          }
        }

        baselineManager.setBaseline(config);
        console.log(`已更新基线配置: ${config.checkType}`);

        if (options.output) {
          const outputPath = path.resolve(process.cwd(), options.output);
          if (baselineManager.saveToFile(outputPath)) {
            console.log(`已保存到: ${outputPath}`);
          }
        }
      }

      // 移除基线配置
      if (options.remove) {
        hasAction = true;
        const checkType = options.remove;

        if (baselineManager.removeBaseline(checkType)) {
          console.log(`已移除基线配置: ${checkType}`);
        } else {
          console.error(`错误: 未找到检查类型 "${checkType}" 的基线配置`);
          process.exit(1);
        }

        if (options.output) {
          const outputPath = path.resolve(process.cwd(), options.output);
          if (baselineManager.saveToFile(outputPath)) {
            console.log(`已保存到: ${outputPath}`);
          }
        }
      }

      // 导出基线配置到文件
      if (options.output && !options.add && !options.update && !options.remove) {
        hasAction = true;
        const outputPath = path.resolve(process.cwd(), options.output);

        if (baselineManager.saveToFile(outputPath)) {
          console.log(`基线配置已导出到: ${outputPath}`);
        } else {
          console.error('导出失败');
          process.exit(1);
        }
      }

      // 从文件导入基线配置
      if (options.import) {
        hasAction = true;
        const importPath = path.resolve(process.cwd(), options.import);

        if (!fs.existsSync(importPath)) {
          console.error(`错误: 文件不存在: ${importPath}`);
          process.exit(1);
        }

        const result = baselineManager.loadFromFile(importPath);
        if (!result.success) {
          console.error('导入失败:');
          result.errors?.forEach(e => console.error(`  - ${e}`));
          process.exit(1);
        }

        console.log(`成功导入 ${result.configs.length} 条基线配置`);

        // 自动导出到输出文件（如果指定）
        if (options.output) {
          const outputPath = path.resolve(process.cwd(), options.output);
          if (baselineManager.saveToFile(outputPath)) {
            console.log(`已保存到: ${outputPath}`);
          }
        }
      }

      // 无参数时显示帮助
      if (!hasAction) {
        baselineCommand.help();
      }

    } catch (error) {
      console.error('执行失败:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });
